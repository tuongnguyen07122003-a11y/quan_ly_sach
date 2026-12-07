import { Router } from "express";
import ActivityLog from "../models/ActivityLog.js";
import { protect, adminOnly } from "../middleware/auth.js";

const router = Router();
router.use(protect, adminOnly);

router.get("/", async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 200, 500);
    const q = String(req.query.q || "").trim();
    const filter = q ? {
      $or: [
        { userName: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        { action: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        { detail: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        { targetType: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        { targetId: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
      ],
    } : {};
    res.json(await ActivityLog.find(filter).sort({ createdAt: -1 }).limit(limit));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
