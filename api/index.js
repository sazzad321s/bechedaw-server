import { createApp } from "../src/app.js";
import { connectToDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";

const app = createApp();

export default async function handler(req, res) {
  try {
    if (env.mongodbUri) {
      await connectToDatabase();
    }
    return app(req, res);
  } catch (err) {
    console.error("Vercel handler error:", err);
    return res.status(500).json({
      success: false,
      message: err?.message || "Server initialization failed",
    });
  }
}
