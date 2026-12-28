import { jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { getCollections } from "../config/db.js";
import { env } from "../config/env.js";
import { AppError } from "./errorHandler.js";

function getJwtSecretBytes() {
  if (!env.jwtSecret) {
    throw new AppError("JWT_SECRET is not configured on the server.", 503);
  }
  return new TextEncoder().encode(env.jwtSecret);
}

function normalizeUserRole(role) {
  if (role === "customer") return "user";
  if (role === "admin" || role === "seller" || role === "user") return role;
  return "user";
}

export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ success: false, message: "Unauthorized: Missing token" });
    }

    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ["HS256"],
    });

    if (!payload?.sub || !ObjectId.isValid(String(payload.sub))) {
      return res.status(401).json({ success: false, message: "Unauthorized: Invalid token subject" });
    }

    const { users } = getCollections();
    const user = await users.findOne({ _id: new ObjectId(String(payload.sub)) });

    if (!user) {
      return res.status(401).json({ success: false, message: "Unauthorized: User not found" });
    }

    if (user.isBanned || user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Your account has been suspended. Please contact support.",
      });
    }

    req.user = {
      ...user,
      role: normalizeUserRole(user.role),
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    return res.status(401).json({ success: false, message: "Unauthorized: Invalid or expired token" });
  }
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token || !env.jwtSecret) {
      return next();
    }

    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ["HS256"],
    });

    if (payload?.sub && ObjectId.isValid(String(payload.sub))) {
      const { users } = getCollections();
      const user = await users.findOne({ _id: new ObjectId(String(payload.sub)) });
      if (user && !user.isBanned && !user.isBlocked) {
        req.user = {
          ...user,
          role: normalizeUserRole(user.role),
        };
      }
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const role = normalizeUserRole(req.user.role);
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ success: false, message: "Forbidden: Insufficient permissions" });
    }
    next();
  };
};

export const requireAdmin = requireRole("admin");
export const requireUser = requireRole("user", "seller", "admin");
export const requireSeller = requireRole("seller", "admin");

export const requireApprovedSeller = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  const role = normalizeUserRole(req.user.role);
  if (role === "admin") {
    return next();
  }
  if (role !== "seller" || req.user.sellerStatus !== "approved") {
    return res.status(403).json({
      success: false,
      message: "Only approved sellers can perform this action.",
    });
  }
  next();
};
