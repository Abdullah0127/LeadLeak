import mongoose from "mongoose";

// Processed Stripe webhook events. Stripe can deliver an event more than
// once; the unique id makes processing idempotent. Rows expire after 30 days.
const stripeEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  type: { type: String, required: true },
  receivedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

const StripeEvent = mongoose.model("StripeEvent", stripeEventSchema);

export default StripeEvent;
