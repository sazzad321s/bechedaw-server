import { getCollections } from "../../config/db.js";
import { AppError } from "../../middleware/errorHandler.js";
import { escapeRegex, sanitizeString, sanitizeUser, toObjectId } from "../../utils/validate.js";

export async function getMyProfile(userId) {
  const { users } = getCollections();
  const user = await users.findOne({ _id: toObjectId(userId, "user ID") });
  if (!user) throw new AppError("User not found", 404);
  return sanitizeUser(user);
}

export async function updateMyProfile(userId, payload) {
  const { users } = getCollections();
  const updates = { updatedAt: new Date() };

  if (payload.name !== undefined) {
    const name = sanitizeString(payload.name, 100);
    if (name.length < 2) throw new AppError("Name must be at least 2 characters", 400);
    updates.name = name;
  }
  if (payload.profileImage !== undefined || payload.image !== undefined) {
    const img = sanitizeString(payload.profileImage ?? payload.image, 1000);
    updates.profileImage = img;
    updates.image = img;
  }
  if (payload.phone !== undefined) {
    updates.phone = sanitizeString(payload.phone, 30);
  }
  if (payload.address !== undefined) {
    updates.address = sanitizeString(payload.address, 300);
  }
  if (payload.businessName !== undefined) {
    updates.businessName = sanitizeString(payload.businessName, 120);
  }
  if (payload.businessDescription !== undefined) {
    updates.businessDescription = sanitizeString(payload.businessDescription, 1000);
  }

  const updated = await users.findOneAndUpdate(
    { _id: toObjectId(userId, "user ID") },
    { $set: updates },
    { returnDocument: "after" }
  );
  if (!updated) throw new AppError("User not found", 404);
  return sanitizeUser(updated);
}

export async function getWishlist(userId) {
  const { users, listings } = getCollections();
  const user = await users.findOne({ _id: toObjectId(userId, "user ID") });
  if (!user) throw new AppError("User not found", 404);

  const wishlistIds = (user.wishlist || [])
    .map((id) => {
      try {
        return toObjectId(id);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  if (wishlistIds.length === 0) return [];

  const items = await listings
    .aggregate([
      {
        $match: {
          _id: { $in: wishlistIds },
          status: { $in: ["approved", "active"] },
        },
      },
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
        $project: {
          title: 1,
          description: 1,
          images: 1,
          price: 1,
          condition: 1,
          location: 1,
          status: 1,
          views: 1,
          createdAt: 1,
          categoryId: 1,
          categoryName: "$category.name",
        },
      },
    ])
    .toArray();

  return items;
}

export async function addToWishlist(userId, listingId) {
  const { users, listings } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  const listing = await listings.findOne({
    _id: lid,
    status: { $in: ["approved", "active"] },
  });
  if (!listing) throw new AppError("Listing not found or unavailable", 404);

  await users.updateOne(
    { _id: toObjectId(userId, "user ID") },
    { $addToSet: { wishlist: lid }, $set: { updatedAt: new Date() } }
  );
  return getWishlist(userId);
}

export async function removeFromWishlist(userId, listingId) {
  const { users } = getCollections();
  const lid = toObjectId(listingId, "listing ID");
  await users.updateOne(
    { _id: toObjectId(userId, "user ID") },
    { $pull: { wishlist: lid }, $set: { updatedAt: new Date() } }
  );
  return getWishlist(userId);
}

export async function listAllUsers({ search = "", role = "", sellerStatus = "" } = {}) {
  const { users } = getCollections();
  const query = {};
  if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [{ name: rx }, { email: rx }, { businessName: rx }];
  }
  if (role) {
    if (role === "user") {
      query.role = { $in: ["user", "customer"] };
    } else {
      query.role = role;
    }
  }
  if (sellerStatus) {
    query.sellerStatus = sellerStatus;
  }

  const docs = await users.find(query).sort({ createdAt: -1 }).toArray();
  return docs.map(sanitizeUser);
}

export async function toggleUserBan(targetUserId, adminId, isBanned) {
  const { users } = getCollections();
  const tid = toObjectId(targetUserId, "user ID");
  if (String(tid) === String(adminId)) {
    throw new AppError("You cannot ban your own admin account", 400);
  }
  const updated = await users.findOneAndUpdate(
    { _id: tid },
    {
      $set: {
        isBanned: Boolean(isBanned),
        isBlocked: Boolean(isBanned),
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  if (!updated) throw new AppError("User not found", 404);
  return sanitizeUser(updated);
}

export async function promoteUserToSeller(targetUserId) {
  const { users } = getCollections();
  const tid = toObjectId(targetUserId, "user ID");
  const target = await users.findOne({ _id: tid });
  if (!target) throw new AppError("User not found", 404);
  if (target.role === "admin") {
    throw new AppError("Cannot change role of an admin account", 400);
  }

  const updated = await users.findOneAndUpdate(
    { _id: tid },
    {
      $set: {
        role: "seller",
        sellerStatus: "approved",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  return sanitizeUser(updated);
}

export async function updateSellerAccountStatus(targetUserId, status) {
  const { users } = getCollections();
  const tid = toObjectId(targetUserId, "user ID");
  if (!["approved", "rejected", "pending"].includes(status)) {
    throw new AppError("Status must be approved, rejected, or pending", 400);
  }
  const target = await users.findOne({ _id: tid });
  if (!target) throw new AppError("User not found", 404);
  if (target.role === "admin") {
    throw new AppError("Cannot change seller status of an admin account", 400);
  }

  const updated = await users.findOneAndUpdate(
    { _id: tid },
    {
      $set: {
        role: "seller",
        sellerStatus: status,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  return sanitizeUser(updated);
}
