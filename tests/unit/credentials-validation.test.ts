import { describe, expect, it } from "vitest";
import { isValidEmail } from "@/lib/credentials-validation";

describe("isValidEmail", () => {
  it("accepts plausible addresses", () => {
    expect(isValidEmail("ana@umss.edu")).toBe(true);
    expect(isValidEmail("  jose.lopez@est.umss.edu ")).toBe(true);
  });

  it("rejects malformed ones", () => {
    expect(isValidEmail("no-es-email")).toBe(false);
    expect(isValidEmail("ana@")).toBe(false);
    expect(isValidEmail("@umss.edu")).toBe(false);
    expect(isValidEmail("ana medio@umss.edu")).toBe(false);
    expect(isValidEmail("")).toBe(false);
  });
});
