import { verify, JwtPayload, VerifyOptions } from "jsonwebtoken";
import { db } from "../drizzle/db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";

const CF_OIDC_CLIENT_ID = process.env.CF_OIDC_CLIENT_ID!;
const CF_OIDC_CLIENT_SECRET = process.env.CF_OIDC_CLIENT_SECRET!;
const CF_OIDC_CALLBACK_URL = process.env.CF_OIDC_CALLBACK_URL!;

const CF_AUTHORIZATION_ENDPOINT = "https://codeforces.com/oauth/authorize";
const CF_TOKEN_ENDPOINT = "https://codeforces.com/oauth/token";
const CF_ISSUER = "https://codeforces.com";

/**
 * Generates the Codeforces OIDC authorization URL.
 * The caller should redirect the user to this URL.
 */
export function getCodeforcesAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: CF_OIDC_CLIENT_ID,
    redirect_uri: CF_OIDC_CALLBACK_URL,
    response_type: "code",
    scope: "openid",
    state,
  });
  return `${CF_AUTHORIZATION_ENDPOINT}?${params.toString()}`;
}

/**
 * Payload returned by Codeforces ID token.
 */
export interface CfIdTokenPayload extends JwtPayload {
  sub: string;
  handle: string;
  avatar: string;
  rating: number;
}

/**
 * Exchanges an authorization code for tokens and verifies the ID token.
 * Returns the verified ID token payload containing the user's Codeforces handle, rating, and avatar.
 */
export async function exchangeCodeForTokens(
  code: string
): Promise<CfIdTokenPayload> {
  const tokenResponse = await fetch(CF_TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: CF_OIDC_CLIENT_ID,
      client_secret: CF_OIDC_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
      redirect_uri: CF_OIDC_CALLBACK_URL,
    }),
  });

  if (!tokenResponse.ok) {
    const errorBody = await tokenResponse.text();
    throw new Error(
      `Token exchange failed: ${tokenResponse.status} ${errorBody}`
    );
  }

  const tokens = (await tokenResponse.json()) as {
    access_token?: string;
    id_token?: string;
    token_type?: string;
    expires_in?: number;
  };

  if (!tokens.id_token) {
    throw new Error("No id_token returned from Codeforces token endpoint.");
  }

  const payload = verifyIdToken(tokens.id_token);
  return payload;
}

/**
 * Verifies the Codeforces ID token signature and claims.
 * Codeforces signs ID tokens with HS256 (symmetric) using the client secret.
 */
function verifyIdToken(idToken: string): CfIdTokenPayload {
  const payload = verify(
    idToken,
    CF_OIDC_CLIENT_SECRET,
    {
      algorithms: ["HS256"],
      issuer: CF_ISSUER,
      audience: CF_OIDC_CLIENT_ID,
    } as VerifyOptions
  ) as CfIdTokenPayload;

  if (!payload.handle) {
    throw new Error("ID token missing required 'handle' claim.");
  }

  return payload;
}

/**
 * Links a verified Codeforces handle from OIDC to an existing authenticated user.
 * Updates cfHandle and cfRating while preserving Google profile fields (name, pfpUrl).
 */
export async function linkCfUserFromOidc(
  payload: CfIdTokenPayload,
  linkToUserId: string
): Promise<typeof users.$inferSelect> {
  const { handle, rating } = payload;

  // Check if this handle is already linked to a different account
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.cfHandle, handle))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing && existing.id !== linkToUserId) {
    throw new Error(
      "This Codeforces handle is already linked to another account."
    );
  }

  const [updatedUser] = await db
    .update(users)
    .set({
      cfHandle: handle,
      cfRating: rating ?? null,
    })
    .where(eq(users.id, linkToUserId))
    .returning();

  if (!updatedUser) {
    throw new Error("User not found.");
  }

  return updatedUser;
}
