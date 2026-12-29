import express from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../middlewares/auth";
import { getUserByHandle } from "../utils/users";
import {
  cfUserStats,
  eventParticipants,
  potdSolves,
  submissions,
  userContests,
  users,
  wrapped25,
} from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { db } from "../drizzle/db";
import { recalculateEventTotals } from "../utils/eventHelpers";

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
  try {
    const authenticatedUser = req.user as typeof users.$inferSelect;
    const { name, cfHandle, email, pfpUrl } = authenticatedUser;
    if (!cfHandle) {
      res
        .status(500)
        .json({ success: false, message: "CodeForces account not linked!" });
      return;
    }
    const userData = await getUserByHandle(cfHandle);
    if (!userData) {
      res.status(500).json({ success: false, message: "User not found!" });
      return;
    }
    res.status(200).json(userData);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/:slug", async (req: Request, res: Response) => {
  const { slug } = req.params as { slug: string };
  try {
    const userData = await getUserByHandle(slug);
    if (!userData) {
      res.status(404).json({ success: false, message: "User not found!" });
      return;
    }
    res.status(200).json(userData);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch("/edit", async (req: Request, res: Response) => {
  try {
    const authenticatedUser = req.user as typeof users.$inferSelect;
    const { id } = authenticatedUser;

    const { pfpUrl, atcoderHandle, leetcodeHandle, codechefHandle } = req.body;

    if (
      pfpUrl === undefined &&
      atcoderHandle === undefined &&
      leetcodeHandle === undefined &&
      codechefHandle === undefined
    ) {
      res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
      return;
    }

    const updateFields: Partial<typeof users.$inferInsert> = {};

    if (pfpUrl !== undefined) updateFields.pfpUrl = pfpUrl;
    if (atcoderHandle !== undefined) updateFields.atcoderHandle = /\s/.test(atcoderHandle) ? null : atcoderHandle.trim() || null;
    if (leetcodeHandle !== undefined)
      updateFields.leetcodeHandle = /\s/.test(leetcodeHandle) ? null : leetcodeHandle.trim() || null;
    if (codechefHandle !== undefined)
      updateFields.codechefHandle = /\s/.test(codechefHandle) ? null : codechefHandle.trim() || null;

    await db.update(users).set(updateFields).where(eq(users.id, id));

    res
      .status(200)
      .json({ success: true, message: "Profile updated successfully." });
  } catch (err: any) {
    const message = err.message || "";

    if (message.includes("atcoder_handle")) {
      res
        .status(409)
        .json({ success: false, message: "AtCoder handle already in use." });
      return;
    } else if (message.includes("leetcode_handle")) {
      res
        .status(409)
        .json({ success: false, message: "LeetCode handle already in use." });
      return;
    } else if (message.includes("codechef_handle")) {
      res
        .status(409)
        .json({ success: false, message: "CodeChef handle already in use." });
      return;
    }

    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

router.post("/unlink-cf", async (req: Request, res: Response) => {
  try {
    const authenticatedUser = req.user as typeof users.$inferSelect;
    const { id } = authenticatedUser;

    const [updatedUser] = await db.transaction(async (tx) => {
      await tx.delete(submissions).where(eq(submissions.userId, id));
      await tx.delete(userContests).where(eq(userContests.userId, id));
      await tx.delete(cfUserStats).where(eq(cfUserStats.userId, id));

      return tx
        .update(users)
        .set({ cfHandle: null, cfRating: null })
        .where(eq(users.id, id))
        .returning();
    });

    if (!updatedUser) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Codeforces handle unlinked. Please verify your handle.",
      user: { ...updatedUser, isCruxMember: false },
    });
  } catch (err: any) {
    console.error("Failed to unlink CF handle:", err);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

router.delete("/", async (req: Request, res: Response) => {
  try {
    const authenticatedUser = req.user as typeof users.$inferSelect;
    const { id } = authenticatedUser;

    const deleted = await db.transaction(async (tx) => {
      const affectedEvents = await tx
        .selectDistinct({ eventId: eventParticipants.eventId })
        .from(eventParticipants)
        .where(eq(eventParticipants.userId, id));

      await tx.delete(eventParticipants).where(eq(eventParticipants.userId, id));

      for (const { eventId } of affectedEvents) {
        await recalculateEventTotals(tx, eventId);
      }

      await tx.delete(submissions).where(eq(submissions.userId, id));
      await tx.delete(userContests).where(eq(userContests.userId, id));
      await tx.delete(potdSolves).where(eq(potdSolves.userId, id));
      await tx.delete(cfUserStats).where(eq(cfUserStats.userId, id));
      await tx.delete(wrapped25).where(eq(wrapped25.userId, id));

      const [deletedUser] = await tx
        .delete(users)
        .where(eq(users.id, id))
        .returning({ id: users.id });

      return deletedUser;
    });

    if (!deleted) {
      res.status(404).json({ success: false, message: "User not found." });
      return;
    }

    req.logout((logoutErr) => {
      if (logoutErr) {
        console.error("Passport logout error after account deletion:", logoutErr);
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          console.error("Session destroy error after account deletion:", destroyErr);
        }
        res.clearCookie("connect.sid", {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
        });
        res.status(200).json({ success: true, message: "Account deleted successfully." });
      });
    });
  } catch (err: any) {
    console.error("Failed to delete account:", err);
    res.status(500).json({ success: false, message: "Internal server error." });
  }
});

export default router;
