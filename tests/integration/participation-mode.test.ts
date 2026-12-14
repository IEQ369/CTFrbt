import { describe, expect, it } from "vitest";
import { POST as register } from "@/app/api/auth/register/route";
import { prisma } from "../helpers/db";

const json = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const account = (alias: string, participationMode: unknown) => ({
  alias,
  name: "Nombre Real",
  password: "secreto123",
  participationMode,
});

describe("participation mode", () => {
  it("register stores the chosen modality", async () => {
    const res = await register(json(account("ana", "IN_PERSON")));
    expect(res.status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({
      where: { alias: "ana" },
    });
    expect(user.participationMode).toBe("IN_PERSON");
  });

  it("register stores the virtual modality", async () => {
    const res = await register(json(account("beto", "VIRTUAL")));
    expect(res.status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({
      where: { alias: "beto" },
    });
    expect(user.participationMode).toBe("VIRTUAL");
  });

  it("register rejects a missing modality", async () => {
    const res = await register(
      json({ alias: "carl", name: "Nombre Real", password: "secreto123" }),
    );
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toContain("required");
  });

  it("register rejects an unknown modality", async () => {
    const res = await register(json(account("dora", "HYBRID")));
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error).toContain("IN_PERSON");
  });
});
