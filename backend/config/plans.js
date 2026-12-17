import "./loadEnv.js";

// ==========================================
// PLANS AND PRICES
// ==========================================
// One place for what each plan allows and costs.
// - USD prices are charged by Stripe (the Stripe Price IDs come from env).
// - PKR prices are for bank transfer / EasyPaisa (overridable from env).
// - The 14-day trial gives Pro limits.

const pkr = (name, fallback) => {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

export const TRIAL_DAYS = 14;
// Days a paid plan keeps working after its period ends (late manual
// payments, failed card renewals) before monitoring pauses.
export const GRACE_DAYS = 3;

export const PLAN_IDS = ["starter", "pro", "agency"];

export const PLANS = {
  starter: {
    id: "starter",
    name: "Starter",
    usd: 5,
    pkr: pkr("PRICE_PKR_STARTER", 1500),
    websites: 1,
    formMonitoring: false,
    stripePriceEnv: "STRIPE_PRICE_STARTER",
  },
  pro: {
    id: "pro",
    name: "Pro",
    usd: 15,
    pkr: pkr("PRICE_PKR_PRO", 4500),
    websites: 5,
    formMonitoring: true,
    stripePriceEnv: "STRIPE_PRICE_PRO",
  },
  agency: {
    id: "agency",
    name: "Agency",
    usd: 39,
    pkr: pkr("PRICE_PKR_AGENCY", 11000),
    websites: 20,
    formMonitoring: true,
    stripePriceEnv: "STRIPE_PRICE_AGENCY",
  },
};

// Manual payments can cover several months at once.
export const MANUAL_MONTH_OPTIONS = [1, 3, 6, 12];

export const stripePriceId = (planId) => process.env[PLANS[planId]?.stripePriceEnv] || null;

export const planForStripePrice = (priceId) =>
  PLAN_IDS.find((id) => priceId && stripePriceId(id) === priceId) || null;

export const publicPlans = () =>
  PLAN_IDS.map((id) => {
    const { stripePriceEnv, ...plan } = PLANS[id];
    return { ...plan, stripeAvailable: Boolean(stripePriceId(id)) };
  });
