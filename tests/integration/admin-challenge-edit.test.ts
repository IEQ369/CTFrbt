vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/admin/challenges/route";
import { PUT } from "@/app/api/admin/challenges/[id]/route";
import { prisma } from "../helpers/db";
import {
  createAdminUser,
  createChallenge,
  createHint,
  createTeam,
  createUser,
  mockSession,
} from "../helpers/factories";

const save = (id: string, body: unknown) =>
  PUT(
    new Request("http://localhost/api/admin/challenges", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

const hintsOf = (challengeId: string) =>
  prisma.hint.findMany({
    where: { challengeId },
    orderBy: { content: "asc" },
    select: { content: true, cost: true },
  });

async function purchase(hintId: string) {
  const team = await createTeam();
  await prisma.teamHint.create({ data: { teamId: team.id, hintId } });
}

describe("admin challenge editing", () => {
  beforeEach(async () => mockSession(await createAdminUser()));

  it("adds, updates and removes hints in one save", async () => {
    const challenge = await createChallenge();
    const kept = await createHint(challenge.id, { content: "b", cost: 1 });
    await createHint(challenge.id, { content: "gone", cost: 2 });

    const res = await save(challenge.id, {
      title: "Edited",
      hints: [
        { id: kept.id, content: "b2", cost: 5 },
        { content: "c", cost: 0 },
      ],
    });

    expect(res.status).toBe(200);
    const { challenge: saved } = await res.json();
    expect(saved.title).toBe("Edited");
    expect(saved.hints).toHaveLength(2);
    expect(await hintsOf(challenge.id)).toEqual([
      { content: "b2", cost: 5 },
      { content: "c", cost: 0 },
    ]);
  });

  it("leaves hints alone when the save does not include them", async () => {
    const challenge = await createChallenge();
    await createHint(challenge.id, { content: "a", cost: 1 });
    expect((await save(challenge.id, { points: 5 })).status).toBe(200);
    expect(await hintsOf(challenge.id)).toEqual([{ content: "a", cost: 1 }]);
  });

  it("allows correcting the text of a purchased hint", async () => {
    const challenge = await createChallenge();
    const hint = await createHint(challenge.id, { content: "typo", cost: 10 });
    await purchase(hint.id);
    const res = await save(challenge.id, {
      hints: [{ id: hint.id, content: "fixed", cost: 10 }],
    });
    expect(res.status).toBe(200);
    expect(await hintsOf(challenge.id)).toEqual([
      { content: "fixed", cost: 10 },
    ]);
    expect(await prisma.teamHint.count({ where: { hintId: hint.id } })).toBe(1);
  });

  it.each(["cost", "removal"])(
    "rejects a %s change on a purchased hint and saves nothing",
    async (change) => {
      const challenge = await createChallenge();
      const hint = await createHint(challenge.id, { content: "a", cost: 10 });
      await purchase(hint.id);
      const res = await save(challenge.id, {
        title: "Must not be saved",
        hints:
          change === "cost" ? [{ id: hint.id, content: "a", cost: 5 }] : [],
      });
      expect(res.status).toBe(409);
      expect(await hintsOf(challenge.id)).toEqual([{ content: "a", cost: 10 }]);
      const stored = await prisma.challenge.findUniqueOrThrow({
        where: { id: challenge.id },
      });
      expect(stored.title).toBe(challenge.title);
    },
  );

  it("does not touch a hint of another challenge", async () => {
    const challenge = await createChallenge();
    const other = await createChallenge();
    const foreign = await createHint(other.id, { content: "mine", cost: 1 });
    const res = await save(challenge.id, {
      hints: [{ id: foreign.id, content: "stolen", cost: 0 }],
    });
    expect(res.status).toBe(409);
    expect(await hintsOf(other.id)).toEqual([{ content: "mine", cost: 1 }]);
  });

  it.each([
    ["not an array", "x"],
    ["empty content", [{ content: "  ", cost: 0 }]],
    ["negative cost", [{ content: "a", cost: -1 }]],
    ["text cost", [{ content: "a", cost: "1" }]],
    ["null entry", [null]],
    [
      "repeated id",
      [
        { id: "x", content: "a", cost: 0 },
        { id: "x", content: "b", cost: 0 },
      ],
    ],
  ])("rejects malformed hints: %s", async (_name, hints) => {
    const challenge = await createChallenge();
    expect((await save(challenge.id, { hints })).status).toBe(400);
  });

  it.each(["title", "description", "category", "difficulty"])(
    "rejects a blank %s",
    async (field) => {
      const challenge = await createChallenge();
      expect((await save(challenge.id, { [field]: "  " })).status).toBe(400);
    },
  );

  it("rejects participants", async () => {
    const challenge = await createChallenge();
    mockSession(await createUser());
    expect((await save(challenge.id, { hints: [] })).status).toBe(403);
  });

  it("GET reports how many teams bought each hint", async () => {
    const challenge = await createChallenge();
    const hint = await createHint(challenge.id);
    await purchase(hint.id);
    const { challenges } = await (await GET()).json();
    const found = challenges.find((c: { id: string }) => c.id === challenge.id);
    expect(found.hints[0]._count.teamHints).toBe(1);
  });
});
