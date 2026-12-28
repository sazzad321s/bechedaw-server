import { getCollections } from "../config/db.js";
import { toObjectId } from "../utils/validate.js";

export async function createNotification({ userId, title, message, type = "info", link = "" }) {
  try {
    const { notifications } = getCollections();
    await notifications.insertOne({
      userId: toObjectId(userId, "userId"),
      title,
      message,
      type,
      link,
      isRead: false,
      createdAt: new Date(),
    });
  } catch (err) {
    console.warn("Failed to create notification:", err.message);
  }
}
