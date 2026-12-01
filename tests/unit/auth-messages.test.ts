import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { authMessage } from "@/lib/auth-messages";

describe("authMessage", () => {
  it("keeps unknown errors readable", () => {
    expect(authMessage("Something new")).toBe("Something new");
  });

  it("covers every error of the register endpoint and of sign-in", () => {
    const register = readFileSync("src/app/api/auth/register/route.ts", "utf8");
    const signin = readFileSync("src/lib/auth.ts", "utf8");
    const errors = [
      ...[...register.matchAll(/(?<=\{\s*)error:\s*"([^"\n]+)"/g)].map(
        (m) => m[1],
      ),
      ...[...signin.matchAll(/new Error\(\s*"([^"]+)"/g)].map((m) => m[1]),
    ];
    expect(errors.length).toBeGreaterThan(8);
    expect(errors.filter((e) => authMessage(e) === e)).toEqual([]);
  });
});
