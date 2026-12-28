import { Router } from "express";
import { getCollections } from "../../config/db.js";
import { requireAdmin, verifyToken } from "../../middleware/auth.js";
import { AppError, asyncHandler } from "../../middleware/errorHandler.js";
import { createNotification } from "../../services/notification.service.js";
import { sendSuccess } from "../../utils/response.js";
import { sanitizeString, toObjectId } from "../../utils/validate.js";

const router = Router();

router.post(
  "/",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { sellerApplications, users } = getCollections();

    if (req.user.role === "admin") {
      throw new AppError("Admins cannot submit seller applications", 400);
    }
    if (req.user.role === "seller" && req.user.sellerStatus === "approved") {
      throw new AppError("You are already an approved seller", 400);
    }

    const existingPending = await sellerApplications.findOne({
      userId: req.user._id,
      status: "pending",
    });
    if (existingPending) {
      throw new AppError("You already have a pending seller application", 409);
    }

    const businessName = sanitizeString(req.body.businessName, 120);
    const businessDescription = sanitizeString(req.body.businessDescription, 1000);
    const nidOrDocument = sanitizeString(req.body.nidOrDocument, 1000);

    if (businessName.length < 2) {
      throw new AppError("Business name is required (min 2 characters)", 400);
    }
    if (businessDescription.length < 10) {
      throw new AppError("Business description must be at least 10 characters", 400);
    }
    if (!nidOrDocument) {
      throw new AppError("NID or verification document is required", 400);
    }

    const doc = {
      userId: req.user._id,
      businessName,
      businessDescription,
      nidOrDocument,
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(),
    };

    const result = await sellerApplications.insertOne(doc);

    await users.updateOne(
      { _id: req.user._id },
      {
        $set: {
          sellerStatus: "pending",
          businessName,
          businessDescription,
          updatedAt: new Date(),
        },
      }
    );

    return sendSuccess(
      res,
      { _id: result.insertedId, ...doc },
      "Seller application submitted successfully",
      201
    );
  })
);

router.get(
  "/me",
  verifyToken,
  asyncHandler(async (req, res) => {
    const { sellerApplications } = getCollections();
    const latest = await sellerApplications
      .find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray();
    return sendSuccess(res, latest[0] || null, "Application fetched");
  })
);

router.get(
  "/",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { sellerApplications } = getCollections();
    const match = {};
    if (req.query.status) {
      match.status = req.query.status;
    }

    const items = await sellerApplications
      .aggregate([
        { $match: match },
        {
          $lookup: {
            from: "user",
            localField: "userId",
            foreignField: "_id",
            as: "applicant",
          },
        },
        { $unwind: { path: "$applicant", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            userId: 1,
            businessName: 1,
            businessDescription: 1,
            nidOrDocument: 1,
            status: 1,
            reviewedBy: 1,
            reviewedAt: 1,
            createdAt: 1,
            applicantName: "$applicant.name",
            applicantEmail: "$applicant.email",
            applicantImage: { $ifNull: ["$applicant.profileImage", "$applicant.image"] },
          },
        },
        { $sort: { createdAt: -1 } },
      ])
      .toArray();

    return sendSuccess(res, items, "Seller applications fetched");
  })
);

router.patch(
  "/:id/review",
  verifyToken,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { sellerApplications, users } = getCollections();
    const appId = toObjectId(req.params.id, "application ID");
    const status = req.body.status;

    if (!["approved", "rejected"].includes(status)) {
      throw new AppError("Status must be 'approved' or 'rejected'", 400);
    }

    const application = await sellerApplications.findOne({ _id: appId });
    if (!application) {
      throw new AppError("Seller application not found", 404);
    }

    const now = new Date();
    const updatedApp = await sellerApplications.findOneAndUpdate(
      { _id: appId },
      {
        $set: {
          status,
          reviewedBy: req.user._id,
          reviewedAt: now,
        },
      },
      { returnDocument: "after" }
    );

    if (status === "approved") {
      await users.updateOne(
        { _id: application.userId },
        {
          $set: {
            role: "seller",
            sellerStatus: "approved",
            businessName: application.businessName,
            businessDescription: application.businessDescription,
            updatedAt: now,
          },
        }
      );
      await createNotification({
        userId: application.userId,
        title: "Seller Application Approved",
        message: `Congratulations! Your store "${application.businessName}" is now approved to sell on Bechedaw.com.`,
        type: "success",
        link: "/dashboard/seller",
      });
    } else {
      await users.updateOne(
        { _id: application.userId },
        {
          $set: {
            sellerStatus: "rejected",
            updatedAt: now,
          },
        }
      );
      await createNotification({
        userId: application.userId,
        title: "Seller Application Rejected",
        message: `Your seller application for "${application.businessName}" was not approved at this time.`,
        type: "warning",
        link: "/dashboard/user/become-seller",
      });
    }

    return sendSuccess(res, updatedApp, `Application ${status}`);
  })
);

export default router;
