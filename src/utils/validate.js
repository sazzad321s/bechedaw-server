import { ObjectId } from "mongodb";
import { AppError } from "../middleware/errorHandler.js";

export const VALID_CONDITIONS = new Set(["new", "like-new", "used", "refurbished"]);
export const VALID_ROLES = new Set(["admin", "user", "seller"]);
export const VALID_SELLER_STATUSES = new Set(["pending", "approved", "rejected"]);

export function toObjectId(id, label = "ID") {
  if (!id || !ObjectId.isValid(String(id))) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return new ObjectId(String(id));
}

export function sanitizeString(value, maxLength = 500) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function parsePositiveNumber(value, label = "Value") {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(`${label} must be a positive number`, 400);
  }
  return num;
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  const normalizedRole = safeUser.role === "customer" ? "user" : (safeUser.role || "user");
  return {
    ...safeUser,
    role: normalizedRole,
    profileImage: safeUser.profileImage || safeUser.image || "",
    isBanned: Boolean(safeUser.isBanned ?? safeUser.isBlocked),
  };
}
