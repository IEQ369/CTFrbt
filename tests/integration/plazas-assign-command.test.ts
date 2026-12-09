import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "@/lib/participants";
import { prisma } from "../helpers/db";

const run = promisify(execFile);
const command = (...args: string[]) =>
  run(
    process.execPath,
    ["--import", "tsx", "scripts/plazas-assign.ts", ...args],
    {
      env: process.env,
    },
  );

beforeEach(async () => {
  await prisma.eventSettings.update({
    where: { id: 1 },
    data: { mode: "INDIVIDUAL" },
  });
  const challenge = await prisma.challenge.create({
    data: {
      sourceId: "forense-01",
      title: "forense-01",
      description: "Reto importado.",
      points: 100,
      category: "forensics",
      difficulty: "easy",
      dynamicFlags: true,
    },
  });
  await prisma.plaza.create({
    data: {
      number: 1,
      flags: {
        create: { challengeId: challenge.id, flag: "scesinoel{plaza-uno}" },
      },
    },
  });
});

describe("plazas-assign command", () => {
  it("shows the plan and assigns only with --apply, never printing a flag", async () => {
    await createAccount({ alias: "ana", name: "ana", password: "x" });

    const dry = await command();
    expect(dry.stdout).toContain("Participantes que reciben plaza: 1");
    expect(dry.stdout).toContain("Para asignar, repite con --apply");
    expect(await prisma.teamFlag.count()).toBe(0);

    const applied = await command("--apply");
    expect(applied.stdout).toContain("Listo: 1 plazas asignadas.");
    expect(await prisma.teamFlag.count()).toBe(1);

    const again = await command("--apply");
    expect(again.stdout).toContain("Todos tienen su plaza. No se cambió nada.");

    for (const output of [dry, applied, again]) {
      expect(output.stdout + output.stderr).not.toContain("scesinoel{");
    }
  }, 60_000);

  it("explains why it refuses and changes nothing", async () => {
    await createAccount({ alias: "ana", name: "ana", password: "x" });
    await createAccount({ alias: "beto", name: "beto", password: "x" });
    const failed = await command("--apply").catch((error) => error);
    expect(failed.code).toBe(1);
    expect(failed.stderr).toContain("Faltan 1 plazas");
    expect(failed.stderr).toContain("No se cambió nada.");
    expect(await prisma.teamFlag.count()).toBe(0);
  }, 60_000);
});
