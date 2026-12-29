import { Router } from "express";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import * as usersService from "./users.service.js";

const router = Router();

router.get(
  "/me",
  verifyToken,
  asyncHandler(async (req, res) => {
    const user = await usersService.getMyProfile(req.user._id);
    return sendSuccess(res, user, "Profile fetched");
  })
);

router.patch(
  "/me",
  verifyToken,
  asyncHandler(async (req, res) => {
    const user = await usersService.updateMyProfile(req.user._id, req.body);
    return sendSuccess(res, user, "Profile updated");
  })
);

router.get(
  "/wishlist",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await usersService.getWishlist(req.user._id);
    return sendSuccess(res, items, "Wishlist fetched");
  })
);

router.post(
  "/wishlist/:listingId",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await usersService.addToWishlist(req.user._id, req.params.listingId);
    return sendSuccess(res, items, "Added to wishlist", 201);
  })
);

router.delete(
  "/wishlist/:listingId",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await usersService.removeFromWishlist(req.user._id, req.params.listingId);
    return sendSuccess(res, items, "Removed from wishlist");
  })
);

// Admin user management
router.get(
  "/",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const items = await usersService.listAllUsers({
      search: req.query.search,
      role: req.query.role,
      sellerStatus: req.query.sellerStatus,
    });
    return sendSuccess(res, items, "Users fetched");
  })
);

router.patch(
  "/:id/ban",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const user = await usersService.toggleUserBan(req.params.id, req.user._id, req.body.isBanned);
    return sendSuccess(res, user, user.isBanned ? "User banned" : "User unbanned");
  })
);

router.patch(
  "/:id/promote-seller",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const user = await usersService.promoteUserToSeller(req.params.id);
    return sendSuccess(res, user, "User promoted to approved seller");
  })
);

router.patch(
  "/:id/seller-status",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const user = await usersService.updateSellerAccountStatus(req.params.id, req.body.status);
    return sendSuccess(res, user, `Seller status updated to ${req.body.status}`);
  })
);

export default router;
