import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { validateDockerfile } from "@/lib/dockerfile";
import { serverMessage } from "@/lib/server-messages";

const FALLBACK = "por defecto";

describe("serverMessage", () => {
  it("translates fixed and variable messages", () => {
    expect(serverMessage("The CTF has ended")).toBe("El CTF terminó.");
    expect(
      serverMessage("Rate limited. Wait 7s before submitting again."),
    ).toBe("Espera 7 s antes de enviar otra flag.");
  });

  it("uses the fallback only when there is no message", () => {
    for (const empty of [undefined, null, "", 5])
      expect(serverMessage(empty, FALLBACK)).toBe(FALLBACK);
    expect(serverMessage("Something new", FALLBACK)).toBe("Something new");
    expect(serverMessage("constructor", FALLBACK)).toBe("constructor");
  });

  it("translates every problem of a Dockerfile", () => {
    const { errors } = validateDockerfile("RUN x\nEXPOSE 1 2");
    expect(errors).toHaveLength(2);
    const text = serverMessage(errors.join("; "));
    for (const error of errors) expect(text).not.toContain(error);
  });

  // The routes a participant uses must have no message left in English.
  it.each([
    "submissions/route.ts",
    "hints/route.ts",
    "teams/route.ts",
    "auth/password/route.ts",
    "challenges/[id]/instance/route.ts",
  ])("covers the errors of %s", (route) => {
    const source = readFileSync(`src/app/api/${route}`, "utf8");
    const errors = [...source.matchAll(/error:\s*"([^"\n]+)"/g)].map(
      (match) => match[1],
    );
    expect(errors.length).toBeGreaterThan(2);
    const missing = errors.filter(
      (error) =>
        serverMessage(error) === error &&
        !["Invalid JSON", "Invalid action"].includes(error),
    );
    expect(missing).toEqual([]);
  });
});
