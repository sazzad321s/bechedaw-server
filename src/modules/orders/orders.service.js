import { getCollections } from "../../config/db.js";
import { env } from "../../config/env.js";
import { AppError } from "../../middleware/errorHandler.js";
import { createNotification } from "../../services/notification.service.js";
import { getStripe } from "../../services/stripe.service.js";
import { escapeRegex, sanitizeString, toObjectId } from "../../utils/validate.js";

async function createCheckoutSessionForOrder({ order, listing, buyer }) {
  const stripe = getStripe();
  const orderId = String(order._id);
  const listingId = String(listing._id);
  const buyerId = String(buyer._id);
  const sellerId = String(listing.sellerId);

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    customer_email: buyer.email,
    client_reference_id: orderId,
    line_items: [
      {
        price_data: {
          currency: "bdt",
          unit_amount: Math.round(order.amount * 100),
          product_data: {
            name: listing.title,
            description: `Condition: ${listing.condition} • Location: ${listing.location}`,
            images: listing.images?.slice(0, 1).filter((u) => u.startsWith("http")) || [],
          },
        },
        quantity: 1,
      },
    ],
    metadata: {
      orderId,
      listingId,
      buyerId,
      sellerId,
      buyerEmail: buyer.email,
      productTitle: listing.title.slice(0, 200),
      amount: String(order.amount),
      currency: "bdt",
    },
    success_url: `${env.clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}`,
    cancel_url: `${env.clientUrl}/payment/cancel?order_id=${orderId}`,
  });

  const { payments } = getCollections();
  const now = new Date();
  await payments.insertOne({
    orderId: order._id,
    stripeSessionId: session.id,
    amount: order.amount,
    currency: "bdt",
    method: "stripe",
    status: "pending",
    gatewayResponse: { id: session.id, status: session.status },
    createdAt: now,
    updatedAt: now,
  });

  return session;
}

export async function createOrderAndCheckout(buyer, payload) {
  const { listings, orders } = getCollections();
  const listingId = toObjectId(payload.listingId, "listingId");

  const shipping = payload.shippingAddress || {};
  const shippingAddress = {
    fullName: sanitizeString(shipping.fullName || buyer.name, 100),
    phone: sanitizeString(shipping.phone || buyer.phone, 30),
    address: sanitizeString(shipping.address || buyer.address, 300),
    city: sanitizeString(shipping.city, 80),
  };

  if (!shippingAddress.fullName || !shippingAddress.phone || !shippingAddress.address || !shippingAddress.city) {
    throw new AppError("Complete shipping address (fullName, phone, address, city) is required", 400);
  }

  const listing = await listings.findOne({ _id: listingId });
  if (!listing) throw new AppError("Listing not found", 404);

  if (!["approved", "active"].includes(listing.status)) {
    throw new AppError("This listing is no longer available for purchase", 400);
  }

  if (String(listing.sellerId) === String(buyer._id)) {
    throw new AppError("You cannot purchase your own listing", 400);
  }

  const now = new Date();
  const orderDoc = {
    buyerId: buyer._id,
    sellerId: listing.sellerId,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
    listingSnapshot: {
      title: listing.title,
      price: listing.price,
      image: listing.images?.[0] || "",
      condition: listing.condition,
      location: listing.location,
    },
    createdAt: now,
    updatedAt: now,
  };

  const insertResult = await orders.insertOne(orderDoc);
  const order = { _id: insertResult.insertedId, ...orderDoc };

  try {
    const session = await createCheckoutSessionForOrder({ order, listing, buyer });
    return {
      orderId: String(order._id),
      sessionId: session.id,
      checkoutUrl: session.url,
    };
  } catch (err) {
    // Clean up order if Stripe session creation fails immediately
    await orders.deleteOne({ _id: order._id });
    throw err;
  }
}

export async function retryOrderPayment(orderId, buyer) {
  const { orders, listings } = getCollections();
  const oid = toObjectId(orderId, "order ID");

  const order = await orders.findOne({ _id: oid });
  if (!order) throw new AppError("Order not found", 404);
  if (String(order.buyerId) !== String(buyer._id)) {
    throw new AppError("Forbidden: Not your order", 403);
  }
  if (order.paymentStatus === "paid") {
    throw new AppError("This order is already paid", 400);
  }
  if (order.status !== "pending") {
    throw new AppError(`Cannot retry payment for an order with status '${order.status}'`, 400);
  }

  const listing = await listings.findOne({ _id: order.listingId });
  if (!listing || !["approved", "active"].includes(listing.status)) {
    throw new AppError("This listing is no longer available for purchase", 400);
  }

  const session = await createCheckoutSessionForOrder({ order, listing, buyer });
  return {
    orderId: String(order._id),
    sessionId: session.id,
    checkoutUrl: session.url,
  };
}

export async function getBuyerOrders(buyerId) {
  const { orders } = getCollections();
  return orders
    .aggregate([
      { $match: { buyerId: toObjectId(buyerId, "buyerId") } },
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
        $lookup: {
          from: "reviews",
          localField: "_id",
          foreignField: "orderId",
          as: "review",
        },
      },
      {
        $addFields: {
          sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
          hasReview: { $gt: [{ $size: "$review" }, 0] },
        },
      },
      { $project: { seller: 0, review: 0 } },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}

export async function getSellerOrders(sellerId) {
  const { orders } = getCollections();
  return orders
    .aggregate([
      { $match: { sellerId: toObjectId(sellerId, "sellerId") } },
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
        $addFields: {
          buyerName: "$buyer.name",
          buyerEmail: "$buyer.email",
        },
      },
      { $project: { buyer: 0 } },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}

export async function getOrderDetails(orderId, user) {
  const { orders, payments, reviews } = getCollections();
  const oid = toObjectId(orderId, "order ID");

  const docs = await orders
    .aggregate([
      { $match: { _id: oid } },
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
          buyerId: 1,
          sellerId: 1,
          listingId: 1,
          amount: 1,
          status: 1,
          paymentStatus: 1,
          shippingAddress: 1,
          listingSnapshot: 1,
          createdAt: 1,
          updatedAt: 1,
          buyerName: "$buyer.name",
          buyerEmail: "$buyer.email",
          sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
          sellerEmail: "$seller.email",
          sellerPhone: "$seller.phone",
        },
      },
    ])
    .toArray();

  const order = docs[0];
  if (!order) throw new AppError("Order not found", 404);

  const isBuyer = String(order.buyerId) === String(user._id);
  const isSeller = String(order.sellerId) === String(user._id);
  const isAdmin = user.role === "admin";
  if (!isBuyer && !isSeller && !isAdmin) {
    throw new AppError("Forbidden: You cannot view this order", 403);
  }

  const [payment, review] = await Promise.all([
    payments.findOne({ orderId: oid }, { sort: { createdAt: -1 } }),
    reviews.findOne({ orderId: oid }),
  ]);

  return { ...order, payment, review };
}

export async function updateOrderStatus(orderId, user, nextStatus) {
  const { orders, payments } = getCollections();
  const oid = toObjectId(orderId, "order ID");
  const order = await orders.findOne({ _id: oid });
  if (!order) throw new AppError("Order not found", 404);

  const isBuyer = String(order.buyerId) === String(user._id);
  const isSeller = String(order.sellerId) === String(user._id);
  const isAdmin = user.role === "admin";

  if (!isBuyer && !isSeller && !isAdmin) {
    throw new AppError("Forbidden", 403);
  }

  const current = order.status;

  if (nextStatus === "shipped") {
    if (!isSeller && !isAdmin) throw new AppError("Only the seller or admin can mark an order as shipped", 403);
    if (current !== "confirmed" || order.paymentStatus !== "paid") {
      throw new AppError("Only paid, confirmed orders can be marked as shipped", 400);
    }
  } else if (nextStatus === "delivered") {
    if (!isBuyer && !isAdmin) throw new AppError("Only the buyer or admin can confirm delivery", 403);
    if (current !== "shipped") {
      throw new AppError("Only shipped orders can be marked as delivered", 400);
    }
  } else if (nextStatus === "cancelled") {
    if (!isBuyer && !isAdmin) throw new AppError("Forbidden", 403);
    if (current !== "pending" || order.paymentStatus === "paid") {
      throw new AppError("Only unpaid pending orders can be cancelled", 400);
    }
  } else if (nextStatus === "refunded") {
    if (!isAdmin) throw new AppError("Only admin can issue refunds", 403);
    if (order.paymentStatus !== "paid") {
      throw new AppError("Only paid orders can be refunded", 400);
    }
  } else {
    throw new AppError("Invalid order status transition", 400);
  }

  const updates = { status: nextStatus, updatedAt: new Date() };
  if (nextStatus === "refunded") {
    updates.paymentStatus = "refunded";
    await payments.updateMany(
      { orderId: oid, status: "paid" },
      { $set: { status: "refunded", updatedAt: new Date() } }
    );
  }

  const updated = await orders.findOneAndUpdate(
    { _id: oid },
    { $set: updates },
    { returnDocument: "after" }
  );

  // Notify relevant party
  if (nextStatus === "shipped") {
    await createNotification({
      userId: order.buyerId,
      title: "Order Shipped",
      message: `Your order for "${order.listingSnapshot?.title || "item"}" has been shipped.`,
      type: "info",
      link: `/dashboard/user/orders/${String(order._id)}`,
    });
  } else if (nextStatus === "delivered") {
    await createNotification({
      userId: order.sellerId,
      title: "Order Delivered",
      message: `Buyer confirmed delivery for "${order.listingSnapshot?.title || "item"}".`,
      type: "success",
      link: `/dashboard/seller/sales`,
    });
  } else if (nextStatus === "refunded") {
    await createNotification({
      userId: order.buyerId,
      title: "Order Refunded",
      message: `Your order for "${order.listingSnapshot?.title || "item"}" has been refunded.`,
      type: "info",
      link: `/dashboard/user/orders/${String(order._id)}`,
    });
  }

  return updated;
}

export async function adminListAllOrders(queryParams) {
  const { orders } = getCollections();
  const match = {};
  if (queryParams.status) match.status = queryParams.status;
  if (queryParams.paymentStatus) match.paymentStatus = queryParams.paymentStatus;
  if (queryParams.search) {
    const s = String(queryParams.search).trim();
    if (/^[0-9a-fA-F]{24}$/.test(s)) {
      match._id = toObjectId(s);
    } else {
      const rx = new RegExp(escapeRegex(s), "i");
      match["listingSnapshot.title"] = rx;
    }
  }

  return orders
    .aggregate([
      { $match: match },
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
          shippingAddress: 1,
          createdAt: 1,
          buyerName: "$buyer.name",
          buyerEmail: "$buyer.email",
          sellerName: { $ifNull: ["$seller.businessName", "$seller.name"] },
        },
      },
      { $sort: { createdAt: -1 } },
    ])
    .toArray();
}
