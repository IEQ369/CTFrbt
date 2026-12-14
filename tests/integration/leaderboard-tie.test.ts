vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { CACHE_KEYS, invalidate } from "@/lib/cache";
import { prisma } from "../helpers/db";
import { createTeam, mockNoSession } from "../helpers/factories";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 19, 14, minute));

async function teamWith(
  name: string,
  score: number,
  changes: [points: number, minute: number][],
) {
  const team = await createTeam({ name, score });
  await prisma.teamPointHistory.createMany({
    data: changes.map(([points, minute]) => ({
      teamId: team.id,
      points,
      totalPoints: score,
      reason: points > 0 ? "CHALLENGE_SOLVE" : "HINT_PURCHASE",
      createdAt: at(minute),
    })),
  });
}

async function ranking(): Promise<string[]> {
  const { teams } = await (await leaderboard()).json();
  return teams.map(
    (t: { rank: number; name: string }) => `${t.rank} ${t.name}`,
  );
}

describe("leaderboard ties", () => {
  beforeEach(() => {
    mockNoSession();
    invalidate(CACHE_KEYS.LEADERBOARD);
  });

  it("puts first whoever reached the score earlier", async () => {
    await teamWith("late", 200, [
      [100, 1],
      [100, 30],
    ]);
    await teamWith("early", 200, [[200, 20]]);
    await teamWith("best", 300, [[300, 50]]);
    expect(await ranking()).toEqual(["1 best", "2 early", "3 late"]);
  });

  it("does not count buying a hint as a later arrival", async () => {
    await teamWith("buyer", 100, [
      [150, 5],
      [-50, 40],
    ]);
    await teamWith("other", 100, [[100, 10]]);
    expect(await ranking()).toEqual(["1 buyer", "2 other"]);
  });

  it("orders teams without points by name", async () => {
    await teamWith("b", 0, []);
    await teamWith("a", 0, []);
    expect(await ranking()).toEqual(["1 a", "2 b"]);
  });
});
