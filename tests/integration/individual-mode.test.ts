vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as teamsPost } from "@/app/api/teams/route";
import { POST as createAsAdmin } from "@/app/api/admin/users/route";
import {
  DELETE as deleteUser,
  PATCH as patchUser,
} from "@/app/api/admin/users/[id]/route";
import {
  DELETE as deleteTeam,
  PATCH as patchTeam,
} from "@/app/api/admin/teams/[id]/route";
import { POST as importData } from "@/app/api/admin/export/route";
import { GET as leaderboard } from "@/app/api/leaderboard/route";
import { GET as game } from "@/app/api/game/route";
import { POST as submit } from "@/app/api/submissions/route";
import { POST as buyHint } from "@/app/api/hints/route";
import { CACHE_KEYS, invalidate } from "@/lib/cache";
import { getEventMode } from "@/lib/event-mode";
import { planSwitch, switchMode } from "@/lib/event-mode-switch";
import { createAccount } from "@/lib/participants";
import { prisma } from "../helpers/db";
import {
  createAdminUser,
  createChallenge,
  createTeam,
  createUser,
  createUserWithTeam,
  mockSession,
} from "../helpers/factories";

const json = (body: unknown, method = "POST") =>
  new Request("http://localhost/api", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const account = (alias: string) => ({
  alias,
  name: "Nombre Real",
  password: "secreto123",
  participationMode: "VIRTUAL",
});
const signUp = (alias: string) => register(json(account(alias)));
const find = (alias: string) =>
  prisma.user.findUniqueOrThrow({ where: { alias }, include: { team: true } });
const setMode = (mode: string) =>
  prisma.eventSettings.update({ where: { id: 1 }, data: { mode } });
const ranking = async () => {
  invalidate(CACHE_KEYS.LEADERBOARD);
  return (await (await leaderboard()).json()).teams as {
    name: string;
    rank: number;
    score: number;
  }[];
};
const startAt = (ms: number) =>
  prisma.gameConfig.create({ data: { startTime: new Date(Date.now() + ms) } });

beforeEach(() => invalidate(CACHE_KEYS.LEADERBOARD));

describe("individual mode", () => {
  beforeEach(() => setMode("INDIVIDUAL"));

  it("gives every new account its own unit", async () => {
    expect((await signUp("ana")).status).toBe(201);
    expect((await signUp("beto")).status).toBe(201);
    const [ana, beto] = [await find("ana"), await find("beto")];
    expect(ana.team?.name).toBe("ana");
    expect(ana.isTeamLeader).toBe(true);
    expect(ana.teamId).not.toBe(beto.teamId);
  });

  it("leaves nothing behind when two sign-ups race for an alias", async () => {
    const codes = await Promise.all(
      Array.from({ length: 4 }, () => signUp("ana").then((r) => r.status)),
    );
    expect(codes.filter((code) => code === 201)).toHaveLength(1);
    expect(codes.filter((code) => code === 409)).toHaveLength(3);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.team.count()).toBe(1);
  });

  it("creates no account when the alias is reserved by a unit", async () => {
    await createTeam({ name: "ana" });
    expect((await signUp("ana")).status).toBe(409);
    expect(await prisma.user.count()).toBe(0);
  });

  it("rejects creating and joining teams by direct request", async () => {
    await signUp("ana");
    const other = await createTeam();
    const loose = await createUser();
    for (const user of [await find("ana"), loose]) {
      mockSession(user);
      for (const body of [
        { action: "create", teamName: "nuevo" },
        { action: "join", teamCode: other.code },
      ]) {
        expect((await teamsPost(json(body))).status).toBe(409);
      }
    }
    expect(await prisma.team.count()).toBe(2);
    expect(await prisma.teamJoinAttempt.count()).toBe(0);
  });

  it("keeps scores, hints and solves apart", async () => {
    await signUp("ana");
    await signUp("beto");
    const challenge = await createChallenge({ flag: "flag{x}", points: 100 });
    const hint = await prisma.hint.create({
      data: { challengeId: challenge.id, content: "pista", cost: 10 },
    });
    const send = () =>
      submit(json({ challengeId: challenge.id, flag: "flag{x}" }));
    const [ana, beto] = [await find("ana"), await find("beto")];

    mockSession(ana);
    expect((await send()).status).toBe(200);
    await send();
    await buyHint(json({ hintId: hint.id }));
    expect((await find("ana")).team?.score).toBe(90);
    expect((await find("beto")).team?.score).toBe(0);
    expect(
      await prisma.teamHint.count({ where: { teamId: beto.teamId! } }),
    ).toBe(0);

    mockSession(beto);
    expect((await send()).status).toBe(200);
    expect(await ranking()).toMatchObject([
      { rank: 1, name: "beto", score: 100 },
      { rank: 2, name: "ana", score: 90 },
    ]);
  });

  it("ranks only participants, by alias and without gaps", async () => {
    await signUp("ana");
    await signUp("beto");
    await createAdminUser();
    await createTeam({ name: "vacio", score: 900 });
    const beto = await find("beto");
    await prisma.team.update({
      where: { id: beto.teamId! },
      data: { score: 500 },
    });
    await prisma.user.update({
      where: { id: beto.id },
      data: { isAdmin: true },
    });
    mockSession(await createAdminUser());
    const teams = await ranking();
    expect(teams).toMatchObject([{ rank: 1, name: "ana" }]);
    expect(teams).toHaveLength(1);
    expect(JSON.stringify(teams)).not.toContain("Nombre Real");
  });

  it("reports the mode publicly", async () => {
    expect(await (await game()).json()).toMatchObject({ mode: "INDIVIDUAL" });
  });

  describe("admin", () => {
    beforeEach(async () => {
      mockSession(await createAdminUser({ alias: "jefe" }));
    });

    it("creates participants with a unit and admins without one", async () => {
      const add = (body: object) => createAsAdmin(json(body));
      expect(
        (await add({ ...account("ana"), isTeamLeader: false })).status,
      ).toBe(201);
      expect((await add({ ...account("otro"), isAdmin: true })).status).toBe(
        201,
      );
      expect((await find("ana")).team?.name).toBe("ana");
      expect((await find("otro")).teamId).toBeNull();
    });

    it("cannot place a new account in somebody's unit", async () => {
      await signUp("ana");
      const { teamId } = await find("ana");
      const res = await createAsAdmin(json({ ...account("beto"), teamId }));
      expect(res.status).toBe(409);
      expect(await prisma.user.count({ where: { alias: "beto" } })).toBe(0);
    });

    it("edits with the current form but cannot move or detach", async () => {
      await signUp("ana");
      await signUp("beto");
      const [ana, beto] = [await find("ana"), await find("beto")];
      const form = {
        name: "Otro nombre",
        isAdmin: false,
        isTeamLeader: true,
        teamId: ana.teamId,
      };
      const patch = (body: object) =>
        patchUser(json(body, "PATCH"), params(ana.id));
      expect((await patch(form)).status).toBe(200);
      for (const change of [
        { teamId: beto.teamId },
        { teamId: "" },
        { isTeamLeader: false },
      ]) {
        expect((await patch({ ...form, ...change })).status).not.toBe(200);
      }
      const after = await find("ana");
      expect(after.name).toBe("Otro nombre");
      expect(after.teamId).toBe(ana.teamId);
      expect(after.isTeamLeader).toBe(true);
    });

    it("gives a unit to an admin who becomes a participant", async () => {
      const admin = await createAdminUser({ alias: "exadmin" });
      const res = await patchUser(
        json({ isAdmin: false, isTeamLeader: false, teamId: "" }, "PATCH"),
        params(admin.id),
      );
      expect(res.status).toBe(200);
      const after = await find("exadmin");
      expect(after.team?.name).toBe("exadmin");
      expect(after.isTeamLeader).toBe(true);
    });

    it("cannot rename or delete a unit but can change its look", async () => {
      await signUp("ana");
      const { team } = await find("ana");
      const patch = (body: object) =>
        patchTeam(json(body, "PATCH"), params(team!.id));
      expect((await patch({ name: "otra" })).status).toBe(409);
      expect((await patch({ code: "OTRO" })).status).toBe(409);
      expect(
        (await patch({ name: "ana", code: team!.code, color: "#ff0000" }))
          .status,
      ).toBe(200);
      const res = await deleteTeam(json({}, "DELETE"), params(team!.id));
      expect(res.status).toBe(409);
      expect((await find("ana")).teamId).toBe(team!.id);
    });

    it("frees the alias of a deleted account only without activity", async () => {
      await signUp("ana");
      await signUp("beto");
      const [ana, beto] = [await find("ana"), await find("beto")];
      await prisma.team.update({
        where: { id: beto.teamId! },
        data: { score: 50 },
      });
      for (const { id } of [ana, beto]) {
        const res = await deleteUser(json({}, "DELETE"), params(id));
        expect(res.status).toBe(200);
      }
      expect((await signUp("ana")).status).toBe(201);
      expect((await signUp("beto")).status).toBe(409);
      expect((await ranking()).map((t) => t.name)).toEqual(["ana"]);
    });

    it("imports settings without touching units, scores or the mode", async () => {
      await signUp("ana");
      const { team } = await find("ana");
      const res = await importData(
        json({
          teams: [{ ...team, score: 9999, name: "otra" }],
          gameConfig: { startTime: new Date().toISOString() },
        }),
      );
      expect(res.status).toBe(200);
      expect((await res.json()).skipped).toEqual(["teams"]);
      expect((await find("ana")).team).toMatchObject({ name: "ana", score: 0 });
      expect(await getEventMode()).toBe("INDIVIDUAL");
    });
  });
});

describe("teams mode", () => {
  it("is the default and keeps accounts without a team", async () => {
    expect(await getEventMode()).toBe("TEAMS");
    await signUp("ana");
    expect((await find("ana")).teamId).toBeNull();
    mockSession(await find("ana"));
    const res = await teamsPost(json({ action: "create", teamName: "Uno" }));
    expect(res.status).toBe(201);
  });

  it("still ranks every team", async () => {
    await createTeam({ name: "vacio" });
    await createUserWithTeam({ isAdmin: true });
    mockSession(await createAdminUser());
    expect(await ranking()).toHaveLength(2);
  });
});

describe("switching the mode", () => {
  it("prepares participants and takes admins out", async () => {
    await createUser({ alias: "ana" });
    const { team } = await createUserWithTeam({ alias: "beto" });
    await createUserWithTeam({ alias: "jefe", isAdmin: true });
    await startAt(3_600_000);
    expect((await switchMode("INDIVIDUAL")).blockers).toEqual([]);
    expect((await find("ana")).team?.name).toBe("ana");
    expect((await find("beto")).team).toMatchObject({
      id: team.id,
      name: "beto",
    });
    expect((await find("jefe")).teamId).toBeNull();
    expect(await prisma.team.count()).toBe(2);
    expect(
      await prisma.activityLog.count({ where: { type: "EVENT_MODE_CHANGED" } }),
    ).toBe(1);
  });

  it("goes back to teams leaving everybody free", async () => {
    await setMode("INDIVIDUAL");
    await signUp("ana");
    expect((await switchMode("TEAMS")).blockers).toEqual([]);
    expect(await find("ana")).toMatchObject({
      teamId: null,
      isTeamLeader: false,
    });
    expect(await prisma.team.count()).toBe(0);
  });

  it("only looks when asked for the plan", async () => {
    await createUser({ alias: "ana" });
    await planSwitch("INDIVIDUAL");
    expect(await getEventMode()).toBe("TEAMS");
    expect(await prisma.team.count()).toBe(0);
  });

  const obstacles: [string, () => Promise<unknown>][] = [
    ["the event started", () => startAt(-1000)],
    [
      "a team has two people",
      async () => {
        const { team } = await createUserWithTeam();
        await createUser({ teamId: team.id });
      },
    ],
    [
      "an alias is the name of another team",
      async () => {
        await createTeam({ name: "ana" });
        await createUser({ alias: "ana" });
      },
    ],
    ["a team has points", () => createTeam({ score: 1 })],
    [
      "there are submissions",
      async () => {
        const { user, team } = await createUserWithTeam();
        const challenge = await createChallenge();
        await prisma.submission.create({
          data: {
            flag: "x",
            isCorrect: false,
            userId: user.id,
            teamId: team.id,
            challengeId: challenge.id,
          },
        });
      },
    ],
    [
      "there are instances",
      async () => {
        const team = await createTeam();
        const challenge = await createChallenge();
        await prisma.challengeInstance.create({
          data: { teamId: team.id, challengeId: challenge.id },
        });
      },
    ],
  ];
  it.each(obstacles)("refuses when %s", async (_name, prepare) => {
    await prepare();
    const before = await prisma.team.findMany();
    expect((await switchMode("INDIVIDUAL")).blockers).not.toEqual([]);
    expect(await getEventMode()).toBe("TEAMS");
    expect(await prisma.team.findMany()).toEqual(before);
  });

  it("never leaves a participant without a unit when sign-ups race it", async () => {
    const aliases = Array.from({ length: 6 }, (_, i) => `user${i}`);
    const [plan] = await Promise.all([
      switchMode("INDIVIDUAL"),
      ...aliases.map((alias) =>
        createAccount({ alias, name: alias, password: "x" }),
      ),
    ]);
    expect(plan.blockers).toEqual([]);
    expect(await prisma.user.count({ where: { teamId: null } })).toBe(0);
    expect(await prisma.team.count()).toBe(aliases.length);
  });

  it("does not let anybody join while it changes", async () => {
    const { team } = await createUserWithTeam();
    const loose = await createUser();
    mockSession(loose);
    const [plan] = await Promise.all([
      switchMode("INDIVIDUAL"),
      teamsPost(json({ action: "join", teamCode: team.code })),
    ]);
    const sizes = await prisma.team.findMany({
      include: { _count: { select: { members: true } } },
    });
    const shared = sizes.some((t) => t._count.members > 1);
    // Either the join came first and the change refused, or the opposite.
    expect(shared).toBe(plan.blockers.length > 0);
    expect(await getEventMode()).toBe(shared ? "TEAMS" : "INDIVIDUAL");
  });
});
