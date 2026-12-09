vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as submit } from "@/app/api/submissions/route";
import { createAccount } from "@/lib/participants";
import { applyAssign, planAssign } from "@/lib/plazas-assign";
import { prisma } from "../helpers/db";
import { mockSession, setGameConfig } from "../helpers/factories";

const flagOf = (plaza: number, challenge: string) =>
  `scesinoel{${String(plaza).padStart(16, "0")}${challenge.padEnd(16, "0").slice(0, 16)}}`;

/** Imported challenges with one flag per seat, as plazas:import leaves them. */
async function importSeats(plazas: number[], sourceIds = ["forense-01"]) {
  for (const sourceId of sourceIds) {
    const challenge = await prisma.challenge.upsert({
      where: { sourceId },
      update: {},
      create: {
        sourceId,
        title: sourceId,
        description: "Reto importado.",
        points: 100,
        category: "forensics",
        difficulty: "easy",
        dynamicFlags: true,
      },
    });
    for (const number of plazas) {
      await prisma.plaza.upsert({
        where: { number },
        update: {},
        create: { number },
      });
      await prisma.plazaFlag.upsert({
        where: {
          plazaNumber_challengeId: {
            plazaNumber: number,
            challengeId: challenge.id,
          },
        },
        update: {},
        create: {
          plazaNumber: number,
          challengeId: challenge.id,
          flag: flagOf(number, sourceId),
        },
      });
    }
  }
}

const participant = (alias: string) =>
  createAccount({ alias, name: alias, password: "x" });

beforeEach(async () => {
  await prisma.eventSettings.update({
    where: { id: 1 },
    data: { mode: "INDIVIDUAL" },
  });
});

describe("plazas assign", () => {
  it("gives each participant the next free seat and its flags, admins none", async () => {
    await importSeats([1, 2, 3]);
    const ana = await participant("ana");
    const beto = await participant("beto");
    await createAccount({
      alias: "jefe",
      name: "jefe",
      password: "x",
      isAdmin: true,
    });
    // Leftovers that are not participants: an admin's team and an empty team.
    const admin = await prisma.user.create({
      data: { alias: "root", name: "root", password: "x", isAdmin: true },
    });
    await prisma.team.create({
      data: {
        name: "de-admin",
        code: "ADM1",
        members: { connect: { id: admin.id } },
      },
    });
    await prisma.team.create({ data: { name: "vacio", code: "VAC1" } });

    const plan = await applyAssign();
    expect(plan).toEqual({
      blockers: [],
      newSeats: 2,
      freeLeft: 1,
      addedFlags: 0,
    });

    const seats = await prisma.plaza.findMany({ orderBy: { number: "asc" } });
    expect(seats.map((s) => s.teamId)).toEqual([ana.teamId, beto.teamId, null]);
    expect(seats[0].assignedAt).not.toBeNull();
    const flag = await prisma.teamFlag.findFirstOrThrow({
      where: { teamId: beto.teamId! },
    });
    expect(flag.flag).toBe(flagOf(2, "forense-01"));
  });

  it("only shows the plan without --apply", async () => {
    await importSeats([1]);
    await participant("ana");
    expect(await planAssign()).toEqual({
      blockers: [],
      newSeats: 1,
      freeLeft: 0,
      addedFlags: 0,
    });
    expect(await prisma.plaza.count({ where: { teamId: { not: null } } })).toBe(
      0,
    );
    expect(await prisma.teamFlag.count()).toBe(0);
  });

  it("does nothing new the second time and serves late sign-ups", async () => {
    await importSeats([1, 2]);
    await participant("ana");
    await applyAssign();
    expect(await applyAssign()).toMatchObject({ newSeats: 0, addedFlags: 0 });

    const late = await participant("tarde");
    expect(await applyAssign()).toMatchObject({ newSeats: 1, freeLeft: 0 });
    const seat = await prisma.plaza.findUniqueOrThrow({ where: { number: 2 } });
    expect(seat.teamId).toBe(late.teamId);
  });

  it("copies flags of a challenge imported after the seats were given", async () => {
    await importSeats([1]);
    const ana = await participant("ana");
    await applyAssign();
    await importSeats([1], ["forense-01", "cripto-01"]);
    expect(await applyAssign()).toMatchObject({ newSeats: 0, addedFlags: 1 });
    expect(
      await prisma.teamFlag.count({ where: { teamId: ana.teamId! } }),
    ).toBe(2);
  });

  it("refuses when there are not enough free seats", async () => {
    await importSeats([1]);
    await participant("ana");
    await participant("beto");
    const plan = await applyAssign();
    expect(plan.blockers).toEqual([
      "Faltan 1 plazas: hay 2 participantes sin plaza y 1 libres. Genera e importa más.",
    ]);
    expect(await prisma.teamFlag.count()).toBe(0);
    expect(await prisma.plaza.count({ where: { teamId: { not: null } } })).toBe(
      0,
    );
  });

  it("refuses outside individual mode", async () => {
    await importSeats([1]);
    await prisma.eventSettings.update({
      where: { id: 1 },
      data: { mode: "TEAMS" },
    });
    expect((await applyAssign()).blockers).toEqual([
      "El evento no está en modo individual: actívalo con pnpm event:mode individual",
    ]);
  });

  it("refuses when a participant already has another flag for that challenge", async () => {
    await importSeats([1]);
    const ana = await participant("ana");
    const challenge = await prisma.challenge.findUniqueOrThrow({
      where: { sourceId: "forense-01" },
    });
    await prisma.teamFlag.create({
      data: {
        teamId: ana.teamId!,
        challengeId: challenge.id,
        flag: "scesinoel{otra}",
      },
    });
    expect((await applyAssign()).blockers).toEqual([
      "1 flags de participantes ya existen con otro valor (¿se emitieron antes de asignar?). Revísalo antes de asignar.",
    ]);
    expect(await prisma.plaza.count({ where: { teamId: { not: null } } })).toBe(
      0,
    );
  });

  it("never gives a seat twice, even if its participant is deleted", async () => {
    await importSeats([1, 2]);
    const ana = await participant("ana");
    await applyAssign();
    await prisma.team.delete({ where: { id: ana.teamId! } });
    const beto = await participant("beto");
    await applyAssign();
    const seats = await prisma.plaza.findMany({ orderBy: { number: "asc" } });
    expect(seats[0]).toMatchObject({ teamId: null });
    expect(seats[0].assignedAt).not.toBeNull();
    expect(seats[1].teamId).toBe(beto.teamId);
  });

  it("accepts the seat's flag and rejects another seat's", async () => {
    await setGameConfig(
      new Date(Date.now() - 60_000),
      new Date(Date.now() + 3_600_000),
    );
    await importSeats([1, 2]);
    const ana = await participant("ana");
    const beto = await participant("beto");
    const challenge = await prisma.challenge.findUniqueOrThrow({
      where: { sourceId: "forense-01" },
    });
    await applyAssign();

    const send = async (user: typeof ana, flag: string) => {
      mockSession(user);
      const res = await submit(
        new Request("http://localhost/api/submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId: challenge.id, flag }),
        }),
      );
      return res.json();
    };
    // Seat 2 belongs to beto: ana cannot use it.
    expect(await send(ana, flagOf(2, "forense-01"))).toMatchObject({
      correct: false,
    });
    expect(await send(beto, flagOf(2, "forense-01"))).toMatchObject({
      correct: true,
    });
  });
});
