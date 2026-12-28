import { Router } from "express";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { sendSuccess } from "../../utils/response.js";
import * as paymentsService from "./payments.service.js";

const router = Router();
const verifyLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });

router.post(
  "/verify",
  verifyToken,
  verifyLimiter,
  asyncHandler(async (req, res) => {
    const result = await paymentsService.verifyCheckoutSession(req.body.sessionId, req.user);
    return sendSuccess(
      res,
      result,
      result.verified ? "Payment verified successfully" : "Payment not yet completed"
    );
  })
);

router.get(
  "/status/:orderId",
  verifyToken,
  asyncHandler(async (req, res) => {
    const status = await paymentsService.getOrderPaymentStatus(req.params.orderId, req.user);
    return sendSuccess(res, status, "Payment status fetched");
  })
);

router.get(
  "/admin/transactions",
  verifyToken,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const items = await paymentsService.adminListTransactions();
    return sendSuccess(res, items, "Transactions fetched");
  })
);

export default router;
