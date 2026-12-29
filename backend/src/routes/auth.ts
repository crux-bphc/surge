import express from "express";
import passport from "passport";
import dotenv from "dotenv";
import {
  getCodeforcesAuthUrl,
  exchangeCodeForTokens,
  linkCfUserFromOidc,
} from "../strategies/codeforces";
import {
  fetchUserSubmissions,
  fetchUserRatingChanges,
} from "../controllers/codeforces";
import crypto from "crypto";
import { db } from "../drizzle/db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { cruxMembers } from "../middlewares/auth";
dotenv.config();

const router = express.Router();

const CLIENT_URL = process.env.VITE_CLIENT_URL || "http://localhost:4173";

console.log(CLIENT_URL);

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 min

function cfErrorRedirect(res: express.Response, error: string) {
  return res.redirect(`${CLIENT_URL}/?cf_error=${encodeURIComponent(error)}`);
}

router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    successRedirect: CLIENT_URL,
    failureRedirect: CLIENT_URL + "/auth/google",
  })
);

// ---- Codeforces OIDC ----

router.get("/codeforces", (req, res) => {
  const userId = (req.user as any)?.id;
  if (!userId) {
    return cfErrorRedirect(res, "Please log in with Google first.");
  }

  const state = crypto.randomBytes(16).toString("hex");
  const session = req.session as any;
  session.cfOauthState = state;
  session.cfOauthStateExpiresAt = Date.now() + OAUTH_STATE_TTL_MS;

  req.session.save((err) => {
    if (err) {
      console.error("Failed to save OAuth state to session:", err);
      return cfErrorRedirect(res, "Failed to start Codeforces verification.");
    }
    const url = getCodeforcesAuthUrl(state);
    return res.redirect(url);
  });
});

router.get("/codeforces/callback", async (req, res) => {
  const { code, state, error } = req.query as {
    code?: string;
    state?: string;
    error?: string;
  };

  if (error) {
    return cfErrorRedirect(res, error);
  }

  if (!code || !state) {
    return cfErrorRedirect(res, "Missing authorization code or state.");
  }

  const session = req.session as any;
  const expectedState = session?.cfOauthState;
  const expiresAt = session?.cfOauthStateExpiresAt;

  // Consume state immediately so it cannot be replayed
  delete session.cfOauthState;
  delete session.cfOauthStateExpiresAt;

  if (!expectedState || expectedState !== state || !expiresAt || Date.now() > expiresAt) {
    return cfErrorRedirect(res, "Invalid or expired OAuth state. Please try again.");
  }

  const existingUserId = (req.user as any)?.id;
  if (!existingUserId) {
    return cfErrorRedirect(res, "Please log in with Google first.");
  }

  try {
    const payload = await exchangeCodeForTokens(code);
    const user = await linkCfUserFromOidc(payload, existingUserId);

    if (user.cfHandle && user.id) {
      // Refresh user data with priority 1 (lower is more urgent), matching CE verification
      await fetchUserSubmissions(user.cfHandle, user.id, 1);
      await fetchUserRatingChanges(user.cfHandle, user.id, 1);
    }

    req.session.save((err) => {
      if (err) {
        console.error("Session save error:", err);
        return cfErrorRedirect(res, "Failed to save session.");
      }
      return res.redirect(CLIENT_URL);
    });
  } catch (err: any) {
    console.error("Codeforces OIDC callback error:", err);
    return cfErrorRedirect(res, err.message || "Codeforces verification failed.");
  }
});

// ---- Existing routes ----
const clearSessionCookie = (res: express.Response) => {
  res.clearCookie("connect.sid", {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
};

router.get("/logout", (req, res) => {
  req.logout((err) => {
    if (err) {
      console.error("Passport logout error:", err);
    }
    req.session.destroy(() => {
      clearSessionCookie(res);
      res.redirect(CLIENT_URL);
    });
  });
});

router.post("/logout", (req, res) => {
  req.logout((err) => {
    if (err) {
      console.error("Passport logout error:", err);
      res.status(500).json({ success: false, message: "Logout failed" });
      return;
    }
    req.session.destroy((destroyErr) => {
      if (destroyErr) {
        console.error("Session destroy error:", destroyErr);
        res.status(500).json({ success: false, message: "Logout failed" });
        return;
      }
      clearSessionCookie(res);
      res.status(200).json({ success: true });
    });
  });
});

router.get("/me", async (req, res) => {
  const userId = (req.user as any)?.id;
  if (!userId) {
    return res.status(401).json({ user: null });
  }
  try {
    const user = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .then((rows) => rows[0]);
    if (!user) {
      return res.status(401).json({ user: null });
    }
    return res.json({
      user: {
        ...user,
        isCruxMember: cruxMembers.has(user.cfHandle ?? ""),
      },
    });
  } catch (err) {
    console.error("/me error:", err);
    return res.status(500).json({ user: null });
  }
});

export default router;
