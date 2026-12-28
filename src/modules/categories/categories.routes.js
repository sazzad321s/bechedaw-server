import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { AppError, asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import { sanitizeString, toObjectId } from "../../utils/validate.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { categories, listings } = getCollections();
    const includeInactive = req.query.includeInactive === "true";
    const match = includeInactive ? {} : { isActive: true };

    const docs = await categories
      .aggregate([
        { $match: match },
        {
          $lookup: {
            from: "listings",
            let: { catId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$categoryId", "$$catId"] },
                      { $in: ["$status", ["approved", "active"]] },
                    ],
                  },
                },
              },
              { $count: "count" },
            ],
            as: "listingStats",
          },
        },
        {
          $addFields: {
            listingCount: { $ifNull: [{ $arrayElemAt: ["$listingStats.count", 0] }, 0] },
          },
        },
        { $project: { listingStats: 0 } },
        { $sort: { name: 1 } },
      ])
      .toArray();

    return sendSuccess(res, docs, "Categories fetched");
  })
);

router.post(
  "/",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { categories } = getCollections();
    const name = sanitizeString(req.body.name, 80);
    const description = sanitizeString(req.body.description, 400);
    const image = sanitizeString(req.body.image, 1000);
    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;

    if (name.length < 2) {
      throw new AppError("Category name must be at least 2 characters", 400);
    }

    const existing = await categories.findOne({ name: new RegExp(`^${name}$`, "i") });
    if (existing) {
      throw new AppError("Category with this name already exists", 409);
    }

    const doc = {
      name,
      description,
      image,
      isActive,
      createdAt: new Date(),
    };
    const result = await categories.insertOne(doc);
    return sendSuccess(res, { _id: result.insertedId, ...doc }, "Category created", 201);
  })
);

router.patch(
  "/:id",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { categories } = getCollections();
    const id = toObjectId(req.params.id, "category ID");
    const updates = {};

    if (req.body.name !== undefined) {
      const name = sanitizeString(req.body.name, 80);
      if (name.length < 2) throw new AppError("Category name must be at least 2 characters", 400);
      updates.name = name;
    }
    if (req.body.description !== undefined) {
      updates.description = sanitizeString(req.body.description, 400);
    }
    if (req.body.image !== undefined) {
      updates.image = sanitizeString(req.body.image, 1000);
    }
    if (req.body.isActive !== undefined) {
      updates.isActive = Boolean(req.body.isActive);
    }

    const updated = await categories.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { returnDocument: "after" }
    );
    if (!updated) throw new AppError("Category not found", 404);
    return sendSuccess(res, updated, "Category updated");
  })
);

router.delete(
  "/:id",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { categories, listings } = getCollections();
    const id = toObjectId(req.params.id, "category ID");

    const refCount = await listings.countDocuments({ categoryId: id });
    if (refCount > 0) {
      throw new AppError(
        `Cannot delete category: ${refCount} listing(s) still reference it.`,
        409
      );
    }

    const deleted = await categories.deleteOne({ _id: id });
    if (deleted.deletedCount === 0) {
      throw new AppError("Category not found", 404);
    }
    return sendSuccess(res, null, "Category deleted");
  })
);

export default router;
