import Stripe from "stripe";

import Subscription from "../models/Subscription.js";
import Payment from "../models/Payment.js";
import StripeEvent from "../models/StripeEvent.js";
import Organization from "../models/Organization.js";
import { buildAppLink } from "../config/appUrl.js";
import { PLANS, planForStripePrice, stripePriceId } from "../config/plans.js";
import { BillingError, clearEntitlementCache, getOrCreateSubscription } from "./billingService.js";
import { sendCardPaymentFailedEmail } from "./billingEmailService.js";

// ==========================================
// STRIPE (card subscriptions)
// ==========================================
// - Checkout creates the subscription; the Customer Portal lets customers
//   change card, switch plan or cancel.
// - Webhooks (signature-verified, processed once per event) keep the
//   workspace's Subscription in sync. The subscription is re-read from
//   Stripe on every event, so out-of-order deliveries cannot leave stale
//   data behind.
// - Stripe is optional: without STRIPE_SECRET_KEY the card option is hidden.

let client = null;
let testClient = null;

export const getStripe = () => {
  if (testClient) return testClient;
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY);
  return client;
};

// Tests inject a fake client; never used in production code.
export const setStripeClientForTests = (fake) => {
  testClient = fake;
};

export const isStripeEnabled = () => Boolean(getStripe() && process.env.STRIPE_WEBHOOK_SECRET);

const requireStripe = () => {
  const stripe = getStripe();
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    throw new BillingError("Card payments are not available right now.", { status: 503, code: "STRIPE_DISABLED" });
  }
  return stripe;
};

// ==========================================
// CHECKOUT AND PORTAL
// ==========================================

export const createCheckoutSession = async ({ organizationId, plan, user }) => {
  const stripe = requireStripe();
  const price = stripePriceId(plan);

  if (!PLANS[plan] || !price) {
    throw new BillingError("This plan cannot be paid by card yet.", { status: 400, code: "INVALID_PLAN" });
  }

  const subscription = await getOrCreateSubscription(organizationId);

  if (
    subscription.provider === "stripe" &&
    ["active", "trialing", "past_due"].includes(subscription.status)
  ) {
    throw new BillingError("This workspace already has a card subscription. Use “Manage card subscription” to change it.", {
      status: 409,
      code: "STRIPE_ACTIVE",
    });
  }

  let customerId = subscription.stripeCustomerId;

  if (!customerId) {
    const organization = await Organization.findById(organizationId).select("name").lean();
    const customer = await stripe.customers.create(
      {
        email: user.email,
        name: organization?.name || user.name,
        metadata: { organizationId: String(organizationId) },
      },
      { idempotencyKey: `customer-${organizationId}` },
    );

    // Keep the first customer if two requests raced.
    const saved = await Subscription.findOneAndUpdate(
      { _id: subscription._id, stripeCustomerId: null },
      { $set: { stripeCustomerId: customer.id } },
      { returnDocument: "after" },
    );
    customerId = saved?.stripeCustomerId || (await Subscription.findById(subscription._id)).stripeCustomerId;
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: String(organizationId),
    line_items: [{ price, quantity: 1 }],
    metadata: { organizationId: String(organizationId), plan },
    subscription_data: { metadata: { organizationId: String(organizationId), plan } },
    allow_promotion_codes: true,
    success_url: buildAppLink("/billing", { checkout: "success" }),
    cancel_url: buildAppLink("/billing", { checkout: "canceled" }),
  });

  return { url: session.url };
};

export const createPortalSession = async ({ organizationId }) => {
  const stripe = requireStripe();
  const subscription = await getOrCreateSubscription(organizationId);

  if (!subscription.stripeCustomerId) {
    throw new BillingError("This workspace has no card subscription.", { status: 400, code: "NO_STRIPE_CUSTOMER" });
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: buildAppLink("/billing"),
  });

  return { url: session.url };
};

// ==========================================
// WEBHOOKS
// ==========================================

export const constructWebhookEvent = (rawBody, signature) => {
  const stripe = requireStripe();
  return stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET);
};

const STATUS_MAP = {
  active: "active",
  trialing: "active",
  past_due: "past_due",
  unpaid: "past_due",
  canceled: "canceled",
  incomplete_expired: "canceled",
  paused: "canceled",
};

const idOf = (value) => (typeof value === "string" ? value : value?.id || null);

const periodEndOf = (stripeSubscription) => {
  const seconds =
    stripeSubscription.items?.data?.[0]?.current_period_end ?? stripeSubscription.current_period_end;
  return seconds ? new Date(seconds * 1000) : null;
};

const findSubscriptionFor = async ({ organizationId, stripeSubscriptionId, customerId }) => {
  if (organizationId) {
    return getOrCreateSubscription(organizationId);
  }
  if (stripeSubscriptionId) {
    const found = await Subscription.findOne({ stripeSubscriptionId });
    if (found) return found;
  }
  if (customerId) {
    return Subscription.findOne({ stripeCustomerId: customerId });
  }
  return null;
};

// Copies a Stripe subscription onto the workspace's Subscription.
export const syncStripeSubscription = async (stripeSubscriptionId, { organizationId = null } = {}) => {
  const stripe = requireStripe();
  const remote = await stripe.subscriptions.retrieve(stripeSubscriptionId);

  const status = STATUS_MAP[remote.status];
  // "incomplete": the first payment has not gone through yet.
  if (!status) return null;

  const local = await findSubscriptionFor({
    organizationId: organizationId || remote.metadata?.organizationId,
    stripeSubscriptionId: remote.id,
    customerId: idOf(remote.customer),
  });

  if (!local) {
    console.error(`Stripe subscription ${remote.id} has no matching workspace.`);
    return null;
  }

  // A newer card subscription has replaced this one: ignore old events.
  if (local.stripeSubscriptionId && local.stripeSubscriptionId !== remote.id && status === "canceled") {
    return local;
  }

  const plan = planForStripePrice(remote.items?.data?.[0]?.price?.id) || local.plan;

  const updated = await Subscription.findByIdAndUpdate(
    local._id,
    {
      $set: {
        provider: "stripe",
        plan,
        status,
        currentPeriodEnd: periodEndOf(remote),
        cancelAtPeriodEnd: Boolean(remote.cancel_at_period_end),
        stripeSubscriptionId: remote.id,
        stripeCustomerId: idOf(remote.customer) || local.stripeCustomerId,
      },
    },
    { returnDocument: "after" },
  );

  clearEntitlementCache(updated.organization);
  return updated;
};

const invoiceSubscriptionId = (invoice) =>
  idOf(invoice.parent?.subscription_details?.subscription) || idOf(invoice.subscription);

const recordInvoice = async (invoice, status) => {
  const local = await findSubscriptionFor({
    stripeSubscriptionId: invoiceSubscriptionId(invoice),
    customerId: idOf(invoice.customer),
  });

  if (!local) return null;

  const line = invoice.lines?.data?.[0];
  const plan = planForStripePrice(idOf(line?.pricing?.price_details?.price) || line?.price?.id) || local.plan;

  await Payment.updateOne(
    { stripeInvoiceId: invoice.id },
    {
      $set: {
        organization: local.organization,
        method: "stripe",
        plan,
        months: 1,
        amount: status === "paid" ? invoice.amount_paid : invoice.amount_due,
        currency: "USD",
        status,
        stripeInvoiceUrl: invoice.hosted_invoice_url || null,
        periodStart: line?.period?.start ? new Date(line.period.start * 1000) : null,
        periodEnd: line?.period?.end ? new Date(line.period.end * 1000) : null,
      },
    },
    { upsert: true },
  );

  return local;
};

const handlers = {
  "checkout.session.completed": async (session) => {
    const organizationId = session.client_reference_id || session.metadata?.organizationId;
    const subscriptionId = idOf(session.subscription);
    if (subscriptionId) await syncStripeSubscription(subscriptionId, { organizationId });
  },
  "customer.subscription.created": (subscription) => syncStripeSubscription(subscription.id),
  "customer.subscription.updated": (subscription) => syncStripeSubscription(subscription.id),
  "customer.subscription.deleted": (subscription) => syncStripeSubscription(subscription.id),
  "invoice.paid": (invoice) => recordInvoice(invoice, "paid"),
  "invoice.payment_failed": async (invoice) => {
    const local = await recordInvoice(invoice, "failed");
    if (local) sendCardPaymentFailedEmail(local.organization).catch(() => {});
    const subscriptionId = invoiceSubscriptionId(invoice);
    if (subscriptionId) await syncStripeSubscription(subscriptionId);
  },
};

// Processes an event once. Returns "processed", "duplicate" or "ignored".
// If processing throws, the event record is removed so Stripe's retry is
// processed again.
export const handleStripeEvent = async (event) => {
  const handler = handlers[event.type];
  if (!handler) return "ignored";

  try {
    await StripeEvent.create({ eventId: event.id, type: event.type });
  } catch (error) {
    if (error.code === 11000) return "duplicate";
    throw error;
  }

  try {
    await handler(event.data.object);
    return "processed";
  } catch (error) {
    await StripeEvent.deleteOne({ eventId: event.id }).catch(() => {});
    throw error;
  }
};
