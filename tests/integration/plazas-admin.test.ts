vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { describe, expect, it, vi } from "vitest";
import { GET as listPlazas } from "@/app/api/admin/plazas/route";
import { GET as showPlaza } from "@/app/api/admin/plazas/[number]/route";
import { POST as submit } from "@/app/api/submissions/route";
import { prisma } from "../helpers/db";
import {
  createAdminUser,
  createChallenge,
  createUserWithTeam,
  mockSession,
  setGameConfig,
} from "../helpers/factories";

const imported = (sourceId: string, title: string) =>
  prisma.challenge.create({
    data: {
      sourceId,
      title,
      description: "Reto importado.",
      points: 100,
      category: "forensics",
      difficulty: "easy",
      dynamicFlags: true,
    },
  });

/** Two imported challenges; seat 1 complete and taken, seat 2 missing one flag. */
async function seats() {
  const forense = await imported("forense-01", "Forense");
  const cripto = await imported("cripto-01", "Cripto");
  await createChallenge({ title: "Reto normal" });
  const { team } = await createUserWithTeam();
  await prisma.plaza.create({
    data: {
      number: 1,
      teamId: team.id,
      assignedAt: new Date(),
      flags: {
        create: [
          { challengeId: forense.id, flag: "scesinoel{uno-forense}" },
          { challengeId: cripto.id, flag: "scesinoel{uno-cripto}" },
        ],
      },
      files: {
        create: {
          challengeId: forense.id,
          name: "evidencia.zip",
          path: "p0001/forense-01/evidencia.zip",
          size: 187,
          sha256: "x",
        },
      },
    },
  });
  await prisma.plaza.create({
    data: {
      number: 2,
      flags: {
        create: { challengeId: forense.id, flag: "scesinoel{dos-forense}" },
      },
    },
  });
  return { team, forense, cripto };
}

const show = (number: string) =>
  showPlaza(new Request("http://localhost/api/admin/plazas/x"), {
    params: Promise.resolve({ number }),
  });

describe("admin plazas", () => {
  it("lists one row per seat with counts and no flags", async () => {
    const { team } = await seats();
    mockSession(await createAdminUser());
    const res = await listPlazas();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.challenges).toBe(2);
    expect(body.plazas).toMatchObject([
      { number: 1, team: { id: team.id, name: team.name }, flags: 2, files: 1 },
      { number: 2, team: null, assignedAt: null, flags: 1, files: 0 },
    ]);
    expect(body.plazas[0].assignedAt).not.toBeNull();
    expect(JSON.stringify(body)).not.toContain("scesinoel{");
  });

  it("shows one seat with each challenge's flag and files", async () => {
    await seats();
    mockSession(await createAdminUser());
    const body = await (await show("2")).json();
    expect(body.challenges).toEqual([
      expect.objectContaining({ sourceId: "cripto-01", flag: null, files: [] }),
      expect.objectContaining({
        sourceId: "forense-01",
        flag: "scesinoel{dos-forense}",
        files: [],
      }),
    ]);
    const one = await (await show("1")).json();
    expect(one.challenges.map((c: { files: unknown }) => c.files)).toEqual([
      [],
      [{ name: "evidencia.zip", size: 187 }],
    ]);
  });

  it("answers 404 for a seat that does not exist", async () => {
    mockSession(await createAdminUser());
    for (const number of ["9", "0", "abc", "1.5"]) {
      expect((await show(number)).status).toBe(404);
    }
  });

  it("is for admins only", async () => {
    await seats();
    const { user } = await createUserWithTeam();
    mockSession(user);
    expect((await listPlazas()).status).toBe(403);
    expect((await show("1")).status).toBe(403);
  });
});

describe("participant without a seat", () => {
  it("is told in Spanish to ask an organizer, not that the flag is wrong", async () => {
    await setGameConfig(
      new Date(Date.now() - 60_000),
      new Date(Date.now() + 3_600_000),
    );
    const { forense } = await seats();
    const { user } = await createUserWithTeam();
    mockSession(user);
    const res = await submit(
      new Request("http://localhost/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: forense.id,
          flag: "scesinoel{inventada}",
        }),
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error:
        "Todavía no tienes una flag asignada para este reto. Avisa a un organizador.",
    });
  });
});
