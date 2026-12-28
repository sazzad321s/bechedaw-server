import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { AppError, asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import { sanitizeString, toObjectId } from "../../utils/validate.js";

const router = Router();

router.post(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { orders, reviews } = getCollections();
    const orderId = toObjectId(req.body.orderId, "orderId");
    const rating = Number(req.body.rating);
    const comment = sanitizeString(req.body.comment, 1000);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError("Rating must be an integer between 1 and 5", 400);
    }
    if (comment.length < 3) {
      throw new AppError("Review comment must be at least 3 characters", 400);
    }

    const order = await orders.findOne({ _id: orderId });
    if (!order) throw new AppError("Order not found", 404);

    if (String(order.buyerId) !== String(req.user._id)) {
      throw new AppError("Forbidden: You can only review your own orders", 403);
    }
    if (order.status !== "delivered") {
      throw new AppError("You can only leave a review after the order is delivered", 400);
    }

    const existing = await reviews.findOne({ orderId });
    if (existing) {
      throw new AppError("You have already reviewed this order", 409);
    }

    const doc = {
      orderId,
      reviewerId: req.user._id,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating,
      comment,
      createdAt: new Date(),
    };

    const result = await reviews.insertOne(doc);
    return sendSuccess(res, { _id: result.insertedId, ...doc }, "Review submitted", 201);
  })
);

router.get(
  "/my-reviews",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { reviews } = getCollections();
    const items = await reviews
      .aggregate([
        { $match: { reviewerId: req.user._id } },
        {
          $lookup: {
            from: "listings",
            localField: "listingId",
            foreignField: "_id",
            as: "listing",
          },
        },
        { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            orderId: 1,
            listingId: 1,
            rating: 1,
            comment: 1,
            createdAt: 1,
            listingTitle: { $ifNull: ["$listing.title", "Listing"] },
            listingImage: { $arrayElemAt: ["$listing.images", 0] },
          },
        },
        { $sort: { createdAt: -1 } },
      ])
      .toArray();
    return sendSuccess(res, items, "My reviews fetched");
  })
);

router.get(
  "/admin/all",
  verifyToken,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const { reviews } = getCollections();
    const items = await reviews
      .aggregate([
        {
          $lookup: {
            from: "user",
            localField: "reviewerId",
            foreignField: "_id",
            as: "reviewer",
          },
        },
        { $unwind: { path: "$reviewer", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "listings",
            localField: "listingId",
            foreignField: "_id",
            as: "listing",
          },
        },
        { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            orderId: 1,
            listingId: 1,
            rating: 1,
            comment: 1,
            createdAt: 1,
            reviewerName: "$reviewer.name",
            reviewerEmail: "$reviewer.email",
            listingTitle: { $ifNull: ["$listing.title", "Deleted listing"] },
          },
        },
        { $sort: { createdAt: -1 } },
      ])
      .toArray();
    return sendSuccess(res, items, "All reviews fetched");
  })
);

router.delete(
  "/:id",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { reviews } = getCollections();
    const deleted = await reviews.deleteOne({ _id: toObjectId(req.params.id, "review ID") });
    if (deleted.deletedCount === 0) throw new AppError("Review not found", 404);
    return sendSuccess(res, null, "Review removed");
  })
);

export default router;
