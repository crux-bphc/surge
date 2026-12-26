import express from "express";
import passport from "passport";
import dotenv from "dotenv";
import {
  getCodeforcesAuthUrl,
  exchangeCodeForTokens,
  findOrCreateCfUser,
} from "../strategies/codeforces";
import crypto from "crypto";
import { db } from "../drizzle/db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { cruxMembers } from "../middlewares/auth";
dotenv.config();

const router = express.Router();

const CLIENT_URL = process.env.VITE_CLIENT_URL || "http://localhost:4173";

console.log(CLIENT_URL);

// In-memory state store for CSRF protection.
// In production, consider using Redis for distributed deployments.
const oauthStateStore = new Set<string>();

function storeState(state: string): void {
  oauthStateStore.add(state);
  setTimeout(() => oauthStateStore.delete(state), 10 * 60 * 1000); // 10 min TTL
}

function consumeState(state: string): boolean {
  if (!oauthStateStore.has(state)) return false;
  oauthStateStore.delete(state);
  return true;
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

router.get("/codeforces", (_req, res) => {
  const state = crypto.randomBytes(16).toString("hex");
  storeState(state);
  const url = getCodeforcesAuthUrl(state);
  res.redirect(url);
});

router.get("/codeforces/callback", async (req, res) => {
  const { code, state, error } = req.query as {
    code?: string;
    state?: string;
    error?: string;
  };

  if (error) {
    return res.redirect(`${CLIENT_URL}/auth/codeforces?error=${error}`);
  }

  if (!code || !state) {
    return res.redirect(
      `${CLIENT_URL}/auth/codeforces?error=missing_code_or_state`
    );
  }

  if (!consumeState(state)) {
    return res.redirect(`${CLIENT_URL}/auth/codeforces?error=invalid_state`);
  }

  try {
    const payload = await exchangeCodeForTokens(code);

    // If user is already authenticated via Google (Passport), link CF handle
    // to that existing user. Otherwise create/find user by cfHandle (direct OIDC login).
    const existingUserId =
      (req.user as any)?.id ?? (req.session as any)?.userId;
    const user = await findOrCreateCfUser(payload, existingUserId);

    // Establish/refresh session (works for both Passport and OIDC users)
    (req.session as any).userId = user.id;
    req.session.save((err) => {
      if (err) {
        console.error("Session save error:", err);
        return res.redirect(
          `${CLIENT_URL}/auth/codeforces?error=session_save_failed`
        );
      }
      return res.redirect(CLIENT_URL);
    });
  } catch (err: any) {
    console.error("Codeforces OIDC callback error:", err);
    return res.redirect(
      `${CLIENT_URL}/auth/codeforces?error=${encodeURIComponent(
        err.message || "authentication_failed"
      )}`
    );
  }
});

// ---- Existing routes ----

router.get("/logout", (req, res) => {
  // Support both Passport (Google) and manual session (Codeforces OIDC) logouts.
  if (req.logout) {
    req.logout((err) => {
      if (err) {
        console.error("Passport logout error:", err);
      }
      (req.session as any).destroy(() => {
        res.redirect(CLIENT_URL);
      });
    });
  } else {
    (req.session as any).destroy(() => {
      res.redirect(CLIENT_URL);
    });
  }
});

router.get("/me", async (req, res) => {
  const userId =
    (req.user as any)?.id ?? (req.session as any)?.userId;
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
