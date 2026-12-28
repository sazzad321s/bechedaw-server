import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { requireAdmin, requireApprovedSeller, verifyToken } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";

const router = Router();

// Buyer / User Analytics
router.get(
  "/user",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { orders, reviews, users } = getCollections();
    const userId = req.user._id;

    const [orderStats, recentOrders, recentReviews, userDoc] = await Promise.all([
      orders
        .aggregate([
          { $match: { buyerId: userId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalSpent: {
                $sum: {
                  $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                },
              },
              pendingOrders: {
                $sum: {
                  $cond: [{ $in: ["$status", ["pending", "confirmed", "shipped"]] }, 1, 0],
                },
              },
              deliveredOrders: {
                $sum: {
                  $cond: [{ $eq: ["$status", "delivered"] }, 1, 0],
                },
              },
            },
          },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: { buyerId: userId } },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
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
              amount: 1,
              status: 1,
              paymentStatus: 1,
              listingSnapshot: 1,
              createdAt: 1,
              sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
            },
          },
        ])
        .toArray(),
      reviews
        .aggregate([
          { $match: { reviewerId: userId } },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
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
              rating: 1,
              comment: 1,
              createdAt: 1,
              listingTitle: { $ifNull: ["$listing.title", "Listing"] },
            },
          },
        ])
        .toArray(),
      users.findOne({ _id: userId }, { projection: { wishlist: 1 } }),
    ]);

    const stats = orderStats[0] || {
      totalOrders: 0,
      totalSpent: 0,
      pendingOrders: 0,
      deliveredOrders: 0,
    };

    return sendSuccess(
      res,
      {
        stats: {
          ...stats,
          wishlistCount: Array.isArray(userDoc?.wishlist) ? userDoc.wishlist.length : 0,
        },
        recentOrders,
        recentReviews,
      },
      "User analytics fetched"
    );
  })
);

// Seller Analytics
router.get(
  "/seller",
  verifyToken,
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const { listings, orders } = getCollections();
    const sellerId = req.user._id;

    const [listingStats, orderStats, monthlySales, recentOrders] = await Promise.all([
      listings
        .aggregate([
          { $match: { sellerId } },
          {
            $group: {
              _id: null,
              totalListings: { $sum: 1 },
              activeListings: {
                $sum: { $cond: [{ $in: ["$status", ["approved", "active"]] }, 1, 0] },
              },
              pendingListings: {
                $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
              },
              soldListings: {
                $sum: { $cond: [{ $eq: ["$status", "sold"] }, 1, 0] },
              },
              totalViews: { $sum: { $ifNull: ["$views", 0] } },
            },
          },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: { sellerId } },
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalRevenue: {
                $sum: {
                  $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                },
              },
              pendingShipments: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$paymentStatus", "paid"] },
                        { $eq: ["$status", "confirmed"] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: { sellerId, paymentStatus: "paid" } },
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
              },
              revenue: { $sum: "$amount" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
          { $limit: 12 },
          {
            $project: {
              _id: 0,
              month: {
                $concat: [
                  { $toString: "$_id.year" },
                  "-",
                  { $toString: "$_id.month" },
                ],
              },
              revenue: 1,
              orders: 1,
            },
          },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: { sellerId } },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: "user",
              localField: "buyerId",
              foreignField: "_id",
              as: "buyer",
            },
          },
          { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              amount: 1,
              status: 1,
              paymentStatus: 1,
              listingSnapshot: 1,
              createdAt: 1,
              buyerName: "$buyer.name",
            },
          },
        ])
        .toArray(),
    ]);

    return sendSuccess(
      res,
      {
        stats: {
          ...(listingStats[0] || {
            totalListings: 0,
            activeListings: 0,
            pendingListings: 0,
            soldListings: 0,
            totalViews: 0,
          }),
          ...(orderStats[0] || {
            totalOrders: 0,
            totalRevenue: 0,
            pendingShipments: 0,
          }),
        },
        monthlySales,
        recentOrders,
      },
      "Seller analytics fetched"
    );
  })
);

// Admin Analytics
router.get(
  "/admin",
  verifyToken,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const { users, listings, orders, sellerApplications } = getCollections();

    const [
      userCounts,
      pendingApplications,
      listingStatusDist,
      orderStats,
      monthlyOrders,
      monthlyListings,
      popularCategories,
    ] = await Promise.all([
      users
        .aggregate([
          {
            $group: {
              _id: null,
              totalUsers: { $sum: 1 },
              totalSellers: {
                $sum: { $cond: [{ $eq: ["$role", "seller"] }, 1, 0] },
              },
              approvedSellers: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ["$role", "seller"] }, { $eq: ["$sellerStatus", "approved"] }] },
                    1,
                    0,
                  ],
                },
              },
              pendingSellers: {
                $sum: { $cond: [{ $eq: ["$sellerStatus", "pending"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      sellerApplications.countDocuments({ status: "pending" }),
      listings
        .aggregate([
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
          { $project: { _id: 0, status: "$_id", count: 1 } },
        ])
        .toArray(),
      orders
        .aggregate([
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              totalRevenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
              paidOrders: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      orders
        .aggregate([
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
              },
              orders: { $sum: 1 },
              revenue: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0] },
              },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
          { $limit: 12 },
          {
            $project: {
              _id: 0,
              month: {
                $concat: [{ $toString: "$_id.year" }, "-", { $toString: "$_id.month" }],
              },
              orders: 1,
              revenue: 1,
            },
          },
        ])
        .toArray(),
      listings
        .aggregate([
          {
            $group: {
              _id: {
                year: { $year: "$createdAt" },
                month: { $month: "$createdAt" },
              },
              listings: { $sum: 1 },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
          { $limit: 12 },
          {
            $project: {
              _id: 0,
              month: {
                $concat: [{ $toString: "$_id.year" }, "-", { $toString: "$_id.month" }],
              },
              listings: 1,
            },
          },
        ])
        .toArray(),
      listings
        .aggregate([
          { $match: { status: { $in: ["approved", "active", "sold"] } } },
          {
            $group: {
              _id: "$categoryId",
              count: { $sum: 1 },
            },
          },
          {
            $lookup: {
              from: "categories",
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              name: { $ifNull: ["$category.name", "Uncategorized"] },
              count: 1,
            },
          },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ])
        .toArray(),
    ]);

    const totalListings = listingStatusDist.reduce((acc, row) => acc + row.count, 0);

    return sendSuccess(
      res,
      {
        stats: {
          ...(userCounts[0] || {
            totalUsers: 0,
            totalSellers: 0,
            approvedSellers: 0,
            pendingSellers: 0,
          }),
          pendingApplications,
          totalListings,
          ...(orderStats[0] || {
            totalOrders: 0,
            totalRevenue: 0,
            paidOrders: 0,
          }),
        },
        listingStatusDistribution: listingStatusDist,
        monthlyOrders,
        monthlyListings,
        popularCategories,
      },
      "Admin analytics fetched"
    );
  })
);

export default router;
