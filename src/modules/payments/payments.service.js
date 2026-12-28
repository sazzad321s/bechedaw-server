import { getCollections } from "../../config/db.js";
import { AppError } from "../../middleware/errorHandler.js";
import { createNotification } from "../../services/notification.service.js";
import { getStripe } from "../../services/stripe.service.js";
import { toObjectId } from "../../utils/validate.js";

export async function verifyCheckoutSession(sessionId, user) {
  if (!sessionId || typeof sessionId !== "string") {
    throw new AppError("Stripe session ID is required", 400);
  }

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (!session) {
    throw new AppError("Checkout session not found", 404);
  }

  const orderIdStr = session.metadata?.orderId || session.client_reference_id;
  const buyerIdStr = session.metadata?.buyerId;

  if (!orderIdStr || !buyerIdStr) {
    throw new AppError("Checkout session is missing order metadata", 400);
  }

  const orderId = toObjectId(orderIdStr, "orderId");
  const { orders, payments, listings } = getCollections();
  const order = await orders.findOne({ _id: orderId });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (user.role !== "admin" && String(order.buyerId) !== String(user._id)) {
    throw new AppError("Forbidden: This order does not belong to you", 403);
  }

  if (String(order.buyerId) !== String(buyerIdStr)) {
    throw new AppError("Session buyer mismatch", 403);
  }

  const expectedAmount = Math.round(order.amount * 100);
  if (session.amount_total !== expectedAmount || session.currency !== "bdt") {
    throw new AppError("Payment amount or currency mismatch", 400);
  }

  const now = new Date();

  if (session.status === "complete" && session.payment_status === "paid") {
    const transactionId =
      typeof session.payment_intent === "string" && session.payment_intent
        ? session.payment_intent
        : session.id;

    // Idempotent conditional update on order
    const updatedOrder = await orders.findOneAndUpdate(
      { _id: order._id, paymentStatus: { $ne: "paid" } },
      {
        $set: {
          paymentStatus: "paid",
          status: "confirmed",
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    await payments.updateOne(
      { stripeSessionId: session.id },
      {
        $set: {
          status: "paid",
          transactionId,
          gatewayResponse: {
            id: session.id,
            status: session.status,
            payment_status: session.payment_status,
            payment_intent: session.payment_intent,
          },
          updatedAt: now,
        },
      }
    );

    if (updatedOrder) {
      // Mark listing sold & send notifications once
      await listings.updateOne(
        { _id: order.listingId, status: { $in: ["approved", "active"] } },
        { $set: { status: "sold", updatedAt: now } }
      );

      await Promise.all([
        createNotification({
          userId: order.buyerId,
          title: "Payment Successful",
          message: `Your payment of ৳${order.amount} for "${order.listingSnapshot?.title || "item"}" is confirmed.`,
          type: "success",
          link: `/dashboard/user/orders/${String(order._id)}`,
        }),
        createNotification({
          userId: order.sellerId,
          title: "New Paid Order Received",
          message: `You received a new paid order for "${order.listingSnapshot?.title || "item"}" (৳${order.amount}).`,
          type: "success",
          link: "/dashboard/seller/sales",
        }),
      ]);
    }

    const latestOrder = updatedOrder || (await orders.findOne({ _id: order._id }));
    return {
      verified: true,
      alreadyProcessed: !updatedOrder,
      paymentStatus: "paid",
      order: latestOrder,
    };
  }

  if (session.status === "expired") {
    await payments.updateOne(
      { stripeSessionId: session.id, status: "pending" },
      {
        $set: {
          status: "failed",
          gatewayResponse: { id: session.id, status: session.status, payment_status: session.payment_status },
          updatedAt: now,
        },
      }
    );
  }

  return {
    verified: false,
    alreadyProcessed: false,
    sessionStatus: session.status,
    paymentStatus: session.payment_status,
    order,
  };
}

export async function getOrderPaymentStatus(orderId, user) {
  const { orders, payments } = getCollections();
  const oid = toObjectId(orderId, "order ID");
  const order = await orders.findOne({ _id: oid });
  if (!order) throw new AppError("Order not found", 404);

  if (
    user.role !== "admin" &&
    String(order.buyerId) !== String(user._id) &&
    String(order.sellerId) !== String(user._id)
  ) {
    throw new AppError("Forbidden", 403);
  }

  const latestPayment = await payments.findOne({ orderId: oid }, { sort: { createdAt: -1 } });

  // If still pending and has a Stripe session, try syncing safely
  if (
    order.paymentStatus === "unpaid" &&
    latestPayment?.stripeSessionId &&
    latestPayment.status === "pending" &&
    String(order.buyerId) === String(user._id)
  ) {
    try {
      const syncResult = await verifyCheckoutSession(latestPayment.stripeSessionId, user);
      return {
        orderId: String(order._id),
        paymentStatus: syncResult.order?.paymentStatus || order.paymentStatus,
        orderStatus: syncResult.order?.status || order.status,
        verified: syncResult.verified,
      };
    } catch {
      // Do not fail status check if Stripe is temporarily unreachable
    }
  }

  return {
    orderId: String(order._id),
    paymentStatus: order.paymentStatus,
    orderStatus: order.status,
    verified: order.paymentStatus === "paid",
    payment: latestPayment,
  };
}

export async function adminListTransactions() {
  const { payments } = getCollections();
  return payments
    .aggregate([
      {
        $lookup: {
          from: "orders",
          localField: "orderId",
          foreignField: "_id",
          as: "order",
        },
      },
      { $unwind: { path: "$order", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "user",
          localField: "order.buyerId",
          foreignField: "_id",
          as: "buyer",
        },
      },
      { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "user",
          localField: "order.sellerId",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          orderId: 1,
          transactionId: 1,
          stripeSessionId: 1,
          amount: 1,
          currency: 1,
          method: 1,
          status: 1,
          createdAt: 1,
          buyerName: "$buyer.name",
          buyerEmail: "$buyer.email",
          sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
          listingTitle: "$order.listingSnapshot.title",
        },
      },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}
