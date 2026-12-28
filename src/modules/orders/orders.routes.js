import { Router } from "express";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { sendSuccess } from "../../utils/response.js";
import * as ordersService from "./orders.service.js";

const router = Router();
const checkoutLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });

router.post(
  "/",
  verifyToken,
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const result = await ordersService.createOrderAndCheckout(req.user, req.body);
    return sendSuccess(res, result, "Order created and Stripe checkout session initialized", 201);
  })
);

router.post(
  "/:id/retry-payment",
  verifyToken,
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const result = await ordersService.retryOrderPayment(req.params.id, req.user);
    return sendSuccess(res, result, "Stripe checkout session re-initialized");
  })
);

router.get(
  "/my-orders",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await ordersService.getBuyerOrders(req.user._id);
    return sendSuccess(res, items, "Buyer orders fetched");
  })
);

router.get(
  "/seller-sales",
  verifyToken,
  asyncHandler(async (req, res) => {
    const items = await ordersService.getSellerOrders(req.user._id);
    return sendSuccess(res, items, "Seller sales fetched");
  })
);

router.get(
  "/admin/all",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const items = await ordersService.adminListAllOrders(req.query);
    return sendSuccess(res, items, "All orders fetched");
  })
);

router.get(
  "/:id",
  verifyToken,
  asyncHandler(async (req, res) => {
    const order = await ordersService.getOrderDetails(req.params.id, req.user);
    return sendSuccess(res, order, "Order details fetched");
  })
);

router.patch(
  "/:id/status",
  verifyToken,
  asyncHandler(async (req, res) => {
    const updated = await ordersService.updateOrderStatus(req.params.id, req.user, req.body.status);
    return sendSuccess(res, updated, `Order status updated to ${req.body.status}`);
  })
);

export default router;
