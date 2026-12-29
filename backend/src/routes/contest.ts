import { db } from "../drizzle/db";
import { userContests, users } from "../drizzle/schema";
import { and, eq, isNotNull } from "drizzle-orm";
import express from "express";
import { Request, Response } from "express";
import { Contest } from "../types/clist";
import dotenv from "dotenv";

dotenv.config();

const { CLIST_USERNAME, CLIST_SECRET } = process.env;
if (!CLIST_USERNAME || !CLIST_SECRET) {
  throw new Error("Missing CLIST credentials in environment variables");
}

const router = express.Router();
let contestsCache: Contest[] = [];

const BASE_URL = "https://clist.by:443/api/v4/contest/";
const HOST_REGEX =
  "^(codeforces\.com|codechef\.com|atcoder\.jp|leetcode\.com)$";

const fetchContests = async () => {
  try {
    const response = await fetch(
      BASE_URL +
        `?limit=100&host__regex=${HOST_REGEX}&order_by=-start`,
      { headers: { Authorization: `ApiKey ${CLIST_USERNAME}:${CLIST_SECRET}` } }
    );

    if (!response.ok) {
      console.log(`Error: Failed to fetch from CList API! (HTTP ${response.status})`);
      return;
    }

    const data = await response.json();

    if (!data.objects || !data.meta) {
      console.log("Error: Something went wrong!");
      return;
    }

    contestsCache = data.objects as Contest[];
  } catch (error) {
    console.log(error);
  }
};

fetchContests();
//Refresh contest cache every 60 minutes
setInterval(fetchContests, 60 * 60 * 1000);

router.get("/", async (req: Request, res: Response) => {
  if (!contestsCache) {
    res.status(500).send({ error: "Internal server error" });
  }

  res.send(contestsCache);
});

router.get("/upcoming", async (req: Request, res: Response) => {
  if (!contestsCache) {
    res.status(500).send({ error: "Internal server error" });
  }

  const upcomingContests: Contest[] = contestsCache.filter(
    (contest) => new Date(contest.start) > new Date()
  );

  res.send(upcomingContests);
});

router.get("/:contestId/standings", async (req: Request, res: Response) => {
  const contestId = parseInt(req.params.contestId);
  if (isNaN(contestId)) {
    res.status(400).json({ message: "Invalid contest ID" });
    return;
  }

  try {
    const standings = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        cfHandle: users.cfHandle,
        pfpUrl: users.pfpUrl,
      })
      .from(users)
      .leftJoin(userContests, eq(users.id, userContests.userId))
      .where(
        and(
          eq(userContests.contestId, contestId),
          isNotNull(userContests.rank),
          isNotNull(users.cfHandle)
        )
      )
      .orderBy(userContests.rank);

    const updatedStandings = standings
      .filter((user) => user.email.endsWith("@hyderabad.bits-pilani.ac.in"))
      .map(({ email, ...user }) => {
        const match = email.match(/f(\d{4})/);
        return { ...user, batch: match ? match[1] : null };
      });

    res.status(200).json(updatedStandings);
  } catch (err) {
    console.error(`error fetching contest standings: ${err}`);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
