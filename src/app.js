import express from "express";
import cors from "cors";
import { connectToDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

import usersRoutes from "./modules/users/users.routes.js";
import categoriesRoutes from "./modules/categories/categories.routes.js";
import listingsRoutes from "./modules/listings/listings.routes.js";
import sellerApplicationsRoutes from "./modules/sellerApplications/sellerApplications.routes.js";
import ordersRoutes from "./modules/orders/orders.routes.js";
import paymentsRoutes from "./modules/payments/payments.routes.js";
import reviewsRoutes from "./modules/reviews/reviews.routes.js";
import notificationsRoutes from "./modules/notifications/notifications.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import aiAssistantRoutes from "./modules/aiAssistant/aiAssistant.routes.js";

export function createApp() {
  const app = express();

  const allowedOrigins = env.clientUrl
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "2mb" }));

  // Ensure MongoDB is connected in serverless environments (e.g. Vercel)
  app.use("/api", async (_req, res, next) => {
    try {
      if (env.mongodbUri) {
        await connectToDatabase();
      }
      next();
    } catch (err) {
      console.error("Database connection error:", err);
      res.status(503).json({
        success: false,
        message: "Database connection unavailable",
      });
    }
  });

  app.get("/", (_req, res) => {
    res.json({
      success: true,
      message: "Bechedaw.com Marketplace API is running",
      version: "1.0.0",
    });
  });

  app.get("/health", (_req, res) => {
    res.json({
      success: true,
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/users", usersRoutes);
  app.use("/api/categories", categoriesRoutes);
  app.use("/api/listings", listingsRoutes);
  app.use("/api/seller-applications", sellerApplicationsRoutes);
  app.use("/api/orders", ordersRoutes);
  app.use("/api/payments", paymentsRoutes);
  app.use("/api/reviews", reviewsRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/ai-assistant", aiAssistantRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
