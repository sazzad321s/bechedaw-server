import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { verifyToken } from "../../middleware/auth.js";
import { asyncHandler, AppError } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import { toObjectId } from "../../utils/validate.js";

const router = Router();

router.get(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { notifications } = getCollections();
    const items = await notifications
      .find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();
    const unreadCount = await notifications.countDocuments({
      userId: req.user._id,
      isRead: false,
    });
    return sendSuccess(res, { items, unreadCount }, "Notifications fetched");
  })
);

router.patch(
  "/read-all",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { notifications } = getCollections();
    await notifications.updateMany(
      { userId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    return sendSuccess(res, null, "All notifications marked as read");
  })
);

router.patch(
  "/:id/read",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { notifications } = getCollections();
    const result = await notifications.findOneAndUpdate(
      { _id: toObjectId(req.params.id, "notification ID"), userId: req.user._id },
      { $set: { isRead: true } },
      { returnDocument: "after" }
    );
    if (!result) {
      throw new AppError("Notification not found", 404);
    }
    return sendSuccess(res, result, "Notification marked as read");
  })
);

export default router;
