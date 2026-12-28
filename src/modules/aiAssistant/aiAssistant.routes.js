import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { env } from "../../config/env.js";
import { AppError, asyncHandler } from "../../middleware/errorHandler.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { sendSuccess } from "../../utils/response.js";
import { escapeRegex, sanitizeString } from "../../utils/validate.js";

const router = Router();
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 25 });

function extractSearchConstraints(message) {
  const lower = message.toLowerCase();
  const priceMatch = lower.match(/(?:under|below|max|less than|<=?)\s*৳?\s*([\d,]+)/i);
  const maxPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, "")) : null;

  const conditions = ["like-new", "refurbished", "used", "new"];
  const matchedCondition = conditions.find((c) => lower.includes(c)) || null;

  const stopWords = new Set([
    "i", "need", "want", "looking", "for", "a", "an", "the", "in", "under",
    "below", "used", "new", "like", "refurbished", "bdt", "taka", "tk",
    "please", "find", "me", "show", "buy", "recommend", "best", "cheap",
    "good", "price", "around", "with", "and", "or", "to", "of", "on", "at",
  ]);

  const keywords = lower
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w) && !/^\d+$/.test(w));

  return { maxPrice, matchedCondition, keywords };
}

router.post(
  "/chat",
  aiLimiter,
  asyncHandler(async (req, res) => {
    const message = sanitizeString(req.body.message, 1000);
    if (!message) {
      throw new AppError("Message is required", 400);
    }

    const { listings, categories } = getCollections();
    const { maxPrice, matchedCondition, keywords } = extractSearchConstraints(message);

    const match = { status: { $in: ["approved", "active"] } };
    if (maxPrice && Number.isFinite(maxPrice) && maxPrice > 0) {
      match.price = { $lte: maxPrice };
    }
    if (matchedCondition) {
      match.condition = matchedCondition;
    }
    if (keywords.length > 0) {
      const rx = new RegExp(keywords.slice(0, 5).map(escapeRegex).join("|"), "i");
      match.$or = [{ title: rx }, { description: rx }, { location: rx }];
    }

    let matchedListings = await listings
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
          $project: {
            title: 1,
            price: 1,
            condition: 1,
            location: 1,
            images: 1,
            description: { $substrCP: ["$description", 0, 180] },
            categoryName: "$category.name",
          },
        },
        { $sort: { views: -1, createdAt: -1 } },
        { $limit: 6 },
      ])
      .toArray();

    // Fallback to top recent approved listings if narrow query matched nothing
    if (matchedListings.length === 0) {
      matchedListings = await listings
        .aggregate([
          { $match: { status: { $in: ["approved", "active"] } } },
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
              price: 1,
              condition: 1,
              location: 1,
              images: 1,
              description: { $substrCP: ["$description", 0, 180] },
              categoryName: "$category.name",
            },
          },
          { $sort: { isFeatured: -1, createdAt: -1 } },
          { $limit: 4 },
        ])
        .toArray();
    }

    const activeCategories = await categories
      .find({ isActive: true }, { projection: { name: 1 } })
      .toArray();

    const safeListingsContext = matchedListings.map((l) => ({
      id: String(l._id),
      title: l.title,
      priceBDT: l.price,
      condition: l.condition,
      location: l.location,
      category: l.categoryName || "General",
      summary: l.description,
    }));

    const systemPrompt = `You are "Bechedaw Assistant", the helpful AI shopping assistant for Bechedaw.com, a community buy & sell marketplace in Bangladesh.
STRICT RULES:
1. NEVER invent products, prices, or availability. Only recommend products from the VERIFIED_LISTINGS JSON below.
2. If no listing matches the user's exact request, honestly say so and mention the closest available categories or listings from VERIFIED_LISTINGS.
3. Explain listing conditions clearly (new, like-new, used, refurbished) and help with Bechedaw.com FAQs:
   - Buying: Click Buy Now on an approved listing, enter shipping address, and pay securely via Stripe Checkout.
   - Selling: Register as a seller or apply via "Become a Seller" with NID verification; once approved by an admin, you can post listings.
   - Reviews: Buyers can leave a 1-5 star review after an order is marked as delivered.
4. Keep responses concise, friendly, and formatted cleanly.

AVAILABLE_CATEGORIES: ${JSON.stringify(activeCategories.map((c) => c.name))}
VERIFIED_LISTINGS: ${JSON.stringify(safeListingsContext)}`;

    let reply = "";

    if (env.geminiApiKey) {
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
            env.geminiApiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [{ text: `${systemPrompt}\n\nUser question: ${message}` }],
                },
              ],
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 512,
              },
            }),
          }
        );

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          reply =
            data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        }
      } catch (err) {
        console.warn("Gemini API error:", err.message);
      }
    }

    if (!reply) {
      if (safeListingsContext.length > 0) {
        const summaryList = safeListingsContext
          .slice(0, 3)
          .map((l) => `• ${l.title} — ৳${l.priceBDT.toLocaleString()} (${l.condition}, ${l.location})`)
          .join("\n");
        reply = `Here are verified listings currently available on Bechedaw.com:\n\n${summaryList}\n\nYou can click any listing card below to view full details or purchase securely with Stripe.`;
      } else {
        reply =
          "I couldn't find matching approved listings right now. Try browsing all listings or checking categories like Electronics, Furniture, Books, or Fashion!";
      }
    }

    return sendSuccess(
      res,
      {
        reply,
        recommendedListings: matchedListings,
      },
      "Assistant response generated"
    );
  })
);

export default router;
