vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/users/import/route";
import { MAX_CSV_CHARS } from "@/lib/csv-import";
import { prisma } from "../helpers/db";
import { createAdminUser, createUser, mockSession } from "../helpers/factories";

const request = (body: unknown, origin?: string) =>
  new Request("http://localhost/api/admin/users/import", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify(body),
  });

const post = (body: unknown, origin?: string) => POST(request(body, origin));

const asAdmin = async () => {
  mockSession(await createAdminUser());
};

const csvOf = (headers: string[], rows: string[][]) =>
  [headers, ...rows].map((cells) => cells.join(",")).join("\n");

describe("admin users import", () => {
  it("rejects non-admins", async () => {
    mockSession(await createUser());
    const res = await post({
      csv: "a,b\n1,2",
      mapping: { alias: "a", name: "b", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(403);
  });

  it("rejects a cross-site origin", async () => {
    await asAdmin();
    const res = await post(
      {
        csv: "a,b\n1,2",
        mapping: { alias: "a", name: "b", modeDefault: "VIRTUAL" },
      },
      "http://evil.example",
    );
    expect(res.status).toBe(403);
  });

  it("imports a mapped CSV with an auto-filled mode", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre y apellido", "Correo electronico"],
      [
        ["ana", "Ana García ", "ana@umss.edu"],
        ["beto", "Beto Beta", "beto@umss.edu"],
      ],
    );
    const res = await post({
      csv,
      mapping: {
        alias: "Nickname",
        name: "Nombre y apellido",
        email: "Correo electronico",
        modeDefault: "IN_PERSON",
      },
    });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.count).toBe(2);
    expect(body.created[0]).toMatchObject({
      alias: "ana",
      name: "Ana García",
      email: "ana@umss.edu",
      participationMode: "IN_PERSON",
    });
    expect(body.created[0].tempPassword).toHaveLength(12);

    const ana = await prisma.user.findUniqueOrThrow({
      where: { alias: "ana" },
    });
    expect(ana.participationMode).toBe("IN_PERSON");
    expect(ana.name).toBe("Ana García");
    expect(ana.teamId).toBeNull();
  });

  it("rejects the whole batch when one row is invalid", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre"],
      [
        ["ana", "Ana"],
        ["ab", "Corto"],
        ["beto", "Beto"],
      ],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.errors).toHaveLength(1);
    expect(body.errors[0].row).toBe(3);
    expect(
      await prisma.user.count({
        where: { alias: { in: ["ana", "ab", "beto"] } },
      }),
    ).toBe(0);
  });

  it("rejects an alias that already exists", async () => {
    await createUser({ alias: "tomado" });
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre"],
      [
        ["tomado", "Tomado"],
        ["libre", "Libre"],
      ],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.errors[0].message).toContain("ya existe");
    expect(await prisma.user.count({ where: { alias: "libre" } })).toBe(0);
  });

  it("rejects duplicate aliases within the file", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre"],
      [
        ["ana", "Ana"],
        ["ana", "Ana Otra"],
      ],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.errors[0].message).toContain("duplicado");
    expect(await prisma.user.count({ where: { alias: "ana" } })).toBe(0);
  });

  it("normalizes the mode from a mapped column", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre", "Modalidad"],
      [
        ["ana", "Ana", "Presencial"],
        ["beto", "Beto", "virtual"],
      ],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", mode: "Modalidad" },
    });
    expect(res.status).toBe(201);

    const [ana, beto] = await prisma.user.findMany({
      where: { alias: { in: ["ana", "beto"] } },
      orderBy: { alias: "asc" },
    });
    expect(ana.participationMode).toBe("IN_PERSON");
    expect(beto.participationMode).toBe("VIRTUAL");
  });

  it("rejects an unresolvable mode", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre", "Modalidad"],
      [["ana", "Ana", "Híbrido"]],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", mode: "Modalidad" },
    });
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.errors[0].message).toContain("Modalidad");
    expect(await prisma.user.count({ where: { alias: "ana" } })).toBe(0);
  });

  it("rejects an invalid email when the column is mapped", async () => {
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre", "Correo"],
      [["ana", "Ana", "no-es-un-email"]],
    );
    const res = await post({
      csv,
      mapping: {
        alias: "Nickname",
        name: "Nombre",
        email: "Correo",
        modeDefault: "VIRTUAL",
      },
    });
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.errors[0].message).toContain("Email");
    expect(await prisma.user.count({ where: { alias: "ana" } })).toBe(0);
  });

  it("rejects a mapped column that is not in the CSV", async () => {
    await asAdmin();
    const res = await post({
      csv: "Nickname,Nombre\nana,Ana",
      mapping: { alias: "Nick", name: "Nombre", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("no existe");
  });

  it("requires a default mode when no mode column is mapped", async () => {
    await asAdmin();
    const res = await post({
      csv: "Nickname,Nombre\nana,Ana",
      mapping: { alias: "Nickname", name: "Nombre" },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("modeDefault");
  });

  it("creates a unit per participant in individual mode", async () => {
    await prisma.eventSettings.update({
      where: { id: 1 },
      data: { mode: "INDIVIDUAL" },
    });
    await asAdmin();
    const csv = csvOf(
      ["Nickname", "Nombre"],
      [
        ["ana", "Ana"],
        ["beto", "Beto"],
      ],
    );
    const res = await post({
      csv,
      mapping: { alias: "Nickname", name: "Nombre", modeDefault: "IN_PERSON" },
    });
    expect(res.status).toBe(201);

    const ana = await prisma.user.findUniqueOrThrow({
      where: { alias: "ana" },
      include: { team: true },
    });
    const beto = await prisma.user.findUniqueOrThrow({
      where: { alias: "beto" },
    });
    expect(ana.team?.name).toBe("ana");
    expect(ana.isTeamLeader).toBe(true);
    expect(beto.teamId).not.toBeNull();
    expect(beto.teamId).not.toBe(ana.teamId);
  });

  it("refuses a CSV larger than the limit", async () => {
    await asAdmin();
    const res = await post({
      csv: "x".repeat(MAX_CSV_CHARS + 1),
      mapping: { alias: "a", name: "b", modeDefault: "VIRTUAL" },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("excede");
  });
});
