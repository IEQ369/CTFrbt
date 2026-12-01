import { describe, expect, it } from "vitest";
import {
  filterUsers,
  isInstanceActive,
  isInstancePaused,
  logColor,
} from "@/lib/admin-view";

const users = [
  { alias: "ieq369", name: "Isai", isAdmin: true, team: null },
  { alias: "pepe", name: "José Pérez", isAdmin: false, team: { id: "t" } },
  { alias: "ana_7", name: "Ana", isAdmin: false, team: null },
];
const find = (...args: [string, Parameters<typeof filterUsers>[2]]) =>
  filterUsers(users, ...args).map((user) => user.alias);

describe("filterUsers", () => {
  it("returns everyone without a query", () => {
    expect(find("  ", "all")).toEqual(["ieq369", "pepe", "ana_7"]);
  });

  it("searches alias and name, ignoring case and accents", () => {
    expect(find("IEQ", "all")).toEqual(["ieq369"]);
    expect(find("jose perez", "all")).toEqual(["pepe"]);
  });

  it("combines the query with the filter", () => {
    expect(find("", "admin")).toEqual(["ieq369"]);
    expect(find("", "no-team")).toEqual(["ieq369", "ana_7"]);
    expect(find("ana", "admin")).toEqual([]);
  });

  it("treats the query as plain text", () => {
    expect(find(".*", "all")).toEqual([]);
  });
});

describe("logColor", () => {
  it("highlights known types and leaves the rest muted", () => {
    expect(logColor("FOREIGN_FLAG_SUBMIT")).toBe("var(--danger)");
    expect(logColor("OTHER")).toBe("var(--fg-muted)");
  });
});

describe("fleet instances", () => {
  const active = (state: string, containerState: string | null = null) =>
    isInstanceActive({ state, containerState });

  it("keeps running, paused and failed ones", () => {
    for (const state of ["RUNNING", "STARTING", "SUSPENDED", "FAILED"])
      expect(active(state)).toBe(true);
  });

  it("hides finished ones unless their container is still alive", () => {
    for (const state of ["STOPPED", "EXPIRED", "NOT_STARTED"])
      expect(active(state, "MISSING")).toBe(false);
    expect(active("STOPPED", "RUNNING")).toBe(true);
  });

  it("recognizes the states of a pause", () => {
    expect(isInstancePaused("RESUMING")).toBe(true);
    expect(isInstancePaused("RUNNING")).toBe(false);
  });
});
