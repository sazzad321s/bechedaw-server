import { getCollections } from "../../config/db.js";
import { AppError } from "../../middleware/errorHandler.js";
import { createNotification } from "../../services/notification.service.js";
import {
  escapeRegex,
  parsePositiveNumber,
  sanitizeString,
  toObjectId,
  VALID_CONDITIONS,
} from "../../utils/validate.js";

export async function getPublicListings(queryParams) {
  const { listings } = getCollections();

  const page = Math.max(1, Number.parseInt(queryParams.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, Number.parseInt(queryParams.limit, 10) || 12));
  const skip = (page - 1) * limit;

  const match = {
    status: { $in: ["approved", "active"] },
  };

  if (queryParams.featured === "true") {
    match.isFeatured = true;
  }

  if (queryParams.categoryId) {
    match.categoryId = toObjectId(queryParams.categoryId, "categoryId");
  }

  if (queryParams.condition && VALID_CONDITIONS.has(queryParams.condition)) {
    match.condition = queryParams.condition;
  }

  if (queryParams.location) {
    match.location = new RegExp(escapeRegex(String(queryParams.location).trim()), "i");
  }

  const minPrice = Number(queryParams.minPrice);
  const maxPrice = Number(queryParams.maxPrice);
  if (Number.isFinite(minPrice) && minPrice >= 0) {
    match.price = { ...(match.price || {}), $gte: minPrice };
  }
  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    match.price = { ...(match.price || {}), $lte: maxPrice };
  }

  if (queryParams.search) {
    const rx = new RegExp(escapeRegex(String(queryParams.search).trim()), "i");
    match.$or = [{ title: rx }, { description: rx }, { location: rx }];
  }

  let sortStage = { createdAt: -1 };
  switch (queryParams.sort) {
    case "price_asc":
      sortStage = { price: 1, createdAt: -1 };
      break;
    case "price_desc":
      sortStage = { price: -1, createdAt: -1 };
      break;
    case "popular":
      sortStage = { views: -1, createdAt: -1 };
      break;
    case "newest":
    default:
      sortStage = { isFeatured: -1, createdAt: -1 };
      break;
  }

  const [totalResults, items] = await Promise.all([
    listings.countDocuments(match),
    listings
      .aggregate([
        { $match: match },
        { $sort: sortStage },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: "categories",
            localField: "categoryId",
            foreignField: "_id",
            as: "category",
          },
        },
        { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "user",
            localField: "sellerId",
            foreignField: "_id",
            as: "seller",
          },
        },
        { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            title: 1,
            description: 1,
            images: 1,
            price: 1,
            condition: 1,
            location: 1,
            status: 1,
            isFeatured: 1,
            views: 1,
            createdAt: 1,
            categoryId: 1,
            categoryName: "$category.name",
            sellerId: 1,
            sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
            sellerImage: { $ifNull: ["$seller.profileImage", "$seller.image"] },
          },
        },
      ])
      .toArray(),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalResults / limit));

  return {
    items,
    pagination: {
      page,
      limit,
      totalResults,
      totalPages,
    },
  };
}

export async function getListingById(id, { incrementView = false, viewer = null } = {}) {
  const { listings, reviews } = getCollections();
  const lid = toObjectId(id, "listing ID");

  if (incrementView) {
    await listings.updateOne({ _id: lid }, { $inc: { views: 1 } });
  }

  const docs = await listings
    .aggregate([
      { $match: { _id: lid } },
      {
        $lookup: {
          from: "categories",
          localField: "categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "user",
          localField: "sellerId",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          title: 1,
          description: 1,
          images: 1,
          price: 1,
          condition: 1,
          location: 1,
          status: 1,
          isFeatured: 1,
          views: 1,
          createdAt: 1,
          updatedAt: 1,
          categoryId: 1,
          categoryName: "$category.name",
          sellerId: 1,
          sellerName: "$seller.name",
          sellerBusinessName: "$seller.businessName",
          sellerImage: { $ifNull: ["$seller.profileImage", "$seller.image"] },
          sellerJoinedAt: "$seller.createdAt",
        },
      },
    ])
    .toArray();

  const listing = docs[0];
  if (!listing) throw new AppError("Listing not found", 404);

  const isPublic = ["approved", "active", "sold"].includes(listing.status);
  const isOwner = viewer && String(viewer._id) === String(listing.sellerId);
  const isAdmin = viewer && viewer.role === "admin";
  if (!isPublic && !isOwner && !isAdmin) {
    throw new AppError("Listing not found", 404);
  }

  const listingReviews = await reviews
    .aggregate([
      { $match: { listingId: lid } },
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
        $project: {
          rating: 1,
          comment: 1,
          createdAt: 1,
          reviewerName: "$reviewer.name",
          reviewerImage: { $ifNull: ["$reviewer.profileImage", "$reviewer.image"] },
        },
      },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();

  return { ...listing, reviews: listingReviews };
}

export async function createListing(sellerId, payload) {
  const { listings, categories } = getCollections();

  const title = sanitizeString(payload.title, 140);
  const description = sanitizeString(payload.description, 3000);
  const location = sanitizeString(payload.location, 120);
  const condition = payload.condition;
  const price = parsePositiveNumber(payload.price, "Price");
  const categoryId = toObjectId(payload.categoryId, "categoryId");

  if (title.length < 3) throw new AppError("Title must be at least 3 characters", 400);
  if (description.length < 10) throw new AppError("Description must be at least 10 characters", 400);
  if (!location) throw new AppError("Location is required", 400);
  if (!VALID_CONDITIONS.has(condition)) {
    throw new AppError("Condition must be new, like-new, used, or refurbished", 400);
  }

  const category = await categories.findOne({ _id: categoryId, isActive: true });
  if (!category) throw new AppError("Selected category does not exist or is inactive", 400);

  const images = Array.isArray(payload.images)
    ? payload.images.map((u) => sanitizeString(u, 1000)).filter(Boolean)
    : [];
  if (images.length === 0) {
    throw new AppError("At least one product image is required", 400);
  }

  const now = new Date();
  const doc = {
    title,
    description,
    images,
    price,
    categoryId,
    condition,
    location,
    sellerId: toObjectId(sellerId, "sellerId"),
    status: "pending",
    isFeatured: false,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };

  const result = await listings.insertOne(doc);
  return { _id: result.insertedId, ...doc };
}

export async function getSellerListings(sellerId) {
  const { listings } = getCollections();
  return listings
    .aggregate([
      { $match: { sellerId: toObjectId(sellerId, "sellerId") } },
      {
        $lookup: {
          from: "categories",
          localField: "categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "orders",
          localField: "_id",
          foreignField: "listingId",
          as: "orders",
        },
      },
      {
        $addFields: {
          categoryName: "$category.name",
          orderCount: { $size: "$orders" },
        },
      },
      { $project: { category: 0, orders: 0 } },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}

export async function updateSellerListing(listingId, user, payload) {
  const { listings, categories } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  const existing = await listings.findOne({ _id: lid });
  if (!existing) throw new AppError("Listing not found", 404);

  if (user.role !== "admin" && String(existing.sellerId) !== String(user._id)) {
    throw new AppError("Forbidden: You can only edit your own listings", 403);
  }

  const updates = { updatedAt: new Date() };
  if (payload.title !== undefined) {
    const title = sanitizeString(payload.title, 140);
    if (title.length < 3) throw new AppError("Title must be at least 3 characters", 400);
    updates.title = title;
  }
  if (payload.description !== undefined) {
    const description = sanitizeString(payload.description, 3000);
    if (description.length < 10) throw new AppError("Description must be at least 10 characters", 400);
    updates.description = description;
  }
  if (payload.price !== undefined) {
    updates.price = parsePositiveNumber(payload.price, "Price");
  }
  if (payload.location !== undefined) {
    const location = sanitizeString(payload.location, 120);
    if (!location) throw new AppError("Location is required", 400);
    updates.location = location;
  }
  if (payload.condition !== undefined) {
    if (!VALID_CONDITIONS.has(payload.condition)) {
      throw new AppError("Invalid condition", 400);
    }
    updates.condition = payload.condition;
  }
  if (payload.categoryId !== undefined) {
    const cid = toObjectId(payload.categoryId, "categoryId");
    const cat = await categories.findOne({ _id: cid, isActive: true });
    if (!cat) throw new AppError("Invalid category", 400);
    updates.categoryId = cid;
  }
  if (Array.isArray(payload.images) && payload.images.length > 0) {
    updates.images = payload.images.map((u) => sanitizeString(u, 1000)).filter(Boolean);
  }

  const updated = await listings.findOneAndUpdate(
    { _id: lid },
    { $set: updates },
    { returnDocument: "after" }
  );
  return updated;
}

export async function deleteListing(listingId, user) {
  const { listings } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  const existing = await listings.findOne({ _id: lid });
  if (!existing) throw new AppError("Listing not found", 404);

  if (user.role !== "admin" && String(existing.sellerId) !== String(user._id)) {
    throw new AppError("Forbidden: You can only delete your own listings", 403);
  }

  // Delete listing without touching historical orders (orders store listingSnapshot)
  await listings.deleteOne({ _id: lid });
  return true;
}

export async function adminListAllListings(queryParams) {
  const { listings } = getCollections();
  const match = {};
  if (queryParams.status) match.status = queryParams.status;
  if (queryParams.categoryId) match.categoryId = toObjectId(queryParams.categoryId, "categoryId");
  if (queryParams.search) {
    const rx = new RegExp(escapeRegex(String(queryParams.search).trim()), "i");
    match.$or = [{ title: rx }, { description: rx }, { location: rx }];
  }

  return listings
    .aggregate([
      { $match: match },
      {
        $lookup: {
          from: "categories",
          localField: "categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "user",
          localField: "sellerId",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          title: 1,
          price: 1,
          condition: 1,
          location: 1,
          images: 1,
          status: 1,
          isFeatured: 1,
          views: 1,
          createdAt: 1,
          categoryName: "$category.name",
          sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
          sellerEmail: "$seller.email",
        },
      },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}

export async function adminUpdateListingStatus(listingId, status) {
  const { listings } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  if (!["approved", "rejected", "active", "pending"].includes(status)) {
    throw new AppError("Invalid listing status", 400);
  }

  const updated = await listings.findOneAndUpdate(
    { _id: lid },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) throw new AppError("Listing not found", 404);

  if (status === "approved" || status === "rejected") {
    await createNotification({
      userId: updated.sellerId,
      title: `Listing ${status === "approved" ? "Approved" : "Rejected"}`,
      message:
        status === "approved"
          ? `Your listing "${updated.title}" is now live on Bechedaw.com.`
          : `Your listing "${updated.title}" was rejected by moderation.`,
      type: status === "approved" ? "success" : "warning",
      link: "/dashboard/seller/listings",
    });
  }

  return updated;
}

export async function adminToggleFeatured(listingId, isFeatured) {
  const { listings } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  const updated = await listings.findOneAndUpdate(
    { _id: lid },
    { $set: { isFeatured: Boolean(isFeatured), updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) throw new AppError("Listing not found", 404);
  return updated;
}
