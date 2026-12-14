vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));

import * as icons from "react-icons/gi";
import { describe, expect, it, vi } from "vitest";
import { PATCH } from "@/app/api/teams/route";
import { prisma } from "../helpers/db";
import { createTeam, createUser, mockSession } from "../helpers/factories";

const save = (icon: unknown) =>
  PATCH(
    new Request("http://localhost/api/teams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ icon }),
    }),
  );

describe("team icon", () => {
  it("only takes names that look like an icon", async () => {
    const team = await createTeam();
    const leader = await createUser({ teamId: team.id, isTeamLeader: true });
    mockSession(leader);

    expect((await save("GiRaven")).status).toBe(200);
    for (const icon of ["constructor", "toString", "__proto__", "Gi", "", 5])
      expect((await save(icon)).status).toBe(400);

    const saved = await prisma.team.findUniqueOrThrow({
      where: { id: team.id },
    });
    expect(saved.icon).toBe("GiRaven");
  });

  it("takes every icon the picker offers", () => {
    const rule = /^Gi[A-Z0-9][A-Za-z0-9]{0,61}$/;
    const names = Object.keys(icons).filter((name) => name.startsWith("Gi"));
    expect(names.length).toBeGreaterThan(4000);
    expect(names.filter((name) => !rule.test(name))).toEqual([]);
  });
});
