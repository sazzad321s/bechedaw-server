import "dotenv/config";

export const env = {
  port: Number(process.env.PORT) || 8000,
  mongodbUri: process.env.MONGODB_URI || "",
  dbName: process.env.DB_NAME || "bechedaw",
  jwtSecret: process.env.JWT_SECRET || "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  nodeEnv: process.env.NODE_ENV || "development",
};
