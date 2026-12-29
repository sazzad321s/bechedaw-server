import { createApp } from "../src/app.js";
import { connectToDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";

const app = createApp();

export default async function handler(req, res) {
  if (env.mongodbUri) {
    await connectToDatabase();
  }
  return app(req, res);
}
