import { Router } from "express";
import {
  optionalAuth,
  requireAdmin,
  requireApprovedSeller,
  verifyToken,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import * as listingsService from "./listings.service.js";

const router = Router();

// Public browse with search, filter, sort, pagination
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const result = await listingsService.getPublicListings(req.query);
    return sendSuccess(res, result.items, "Listings fetched", 200, result.pagination);
  })
);

// Seller's own listings
router.get(
  "/my-listings",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await listingsService.getSellerListings(req.user._id);
    return sendSuccess(res, items, "Seller listings fetched");
  })
);

// Admin all listings
router.get(
  "/admin/all",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const items = await listingsService.adminListAllListings(req.query);
    return sendSuccess(res, items, "All listings fetched");
  })
);

// Public or owner/admin listing details
router.get(
  "/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const incrementView = req.query.view === "1" || req.query.view === "true";
    const listing = await listingsService.getListingById(req.params.id, {
      incrementView,
      viewer: req.user || null,
    });
    return sendSuccess(res, listing, "Listing fetched");
  })
);

// Create listing (approved sellers & admins only)
router.post(
  "/",
  verifyToken,
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const created = await listingsService.createListing(req.user._id, req.body);
    return sendSuccess(res, created, "Listing submitted for admin approval", 201);
  })
);

// Update listing (owner or admin)
router.patch(
  "/:id",
  verifyToken,
  asyncHandler(async (req, res) => {
    const updated = await listingsService.updateSellerListing(req.params.id, req.user, req.body);
    return sendSuccess(res, updated, "Listing updated");
  })
);

// Delete listing (owner or admin)
router.delete(
  "/:id",
  verifyToken,
  asyncHandler(async (req, res) => {
    await listingsService.deleteListing(req.params.id, req.user);
    return sendSuccess(res, null, "Listing deleted");
  })
);

// Admin approve/reject
router.patch(
  "/:id/status",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const updated = await listingsService.adminUpdateListingStatus(req.params.id, req.body.status);
    return sendSuccess(res, updated, `Listing status updated to ${req.body.status}`);
  })
);

// Admin feature/unfeature
router.patch(
  "/:id/feature",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const updated = await listingsService.adminToggleFeatured(req.params.id, req.body.isFeatured);
    return sendSuccess(res, updated, "Listing featured status updated");
  })
);

export default router;
