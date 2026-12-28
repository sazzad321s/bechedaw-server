import Stripe from "stripe";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";

let stripeClient = null;

export function getStripe() {
  if (!env.stripeSecretKey) {
    throw new AppError("Stripe is not configured on the server (missing STRIPE_SECRET_KEY).", 503);
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}
