import { describe, expect, it } from "vitest";
import {
  normalizeParticipationMode,
  parseParticipationMode,
} from "@/lib/participation-mode";

describe("parseParticipationMode", () => {
  it("accepts only the exact enum values", () => {
    expect(parseParticipationMode("IN_PERSON")).toBe("IN_PERSON");
    expect(parseParticipationMode("VIRTUAL")).toBe("VIRTUAL");
    expect(parseParticipationMode("Presencial")).toBeNull();
    expect(parseParticipationMode(undefined)).toBeNull();
  });
});

describe("normalizeParticipationMode", () => {
  it("resolves enum values and free text", () => {
    expect(normalizeParticipationMode("IN_PERSON")).toBe("IN_PERSON");
    expect(normalizeParticipationMode("Presencial")).toBe("IN_PERSON");
    expect(normalizeParticipationMode("presencial")).toBe("IN_PERSON");
    expect(normalizeParticipationMode("PRESENCIAL")).toBe("IN_PERSON");
    expect(normalizeParticipationMode("in-person")).toBe("IN_PERSON");
    expect(normalizeParticipationMode("Virtual")).toBe("VIRTUAL");
    expect(normalizeParticipationMode(" virtual ")).toBe("VIRTUAL");
  });

  it("rejects anything else", () => {
    expect(normalizeParticipationMode("HYBRID")).toBeNull();
    expect(normalizeParticipationMode("")).toBeNull();
    expect(normalizeParticipationMode(42)).toBeNull();
    expect(normalizeParticipationMode(null)).toBeNull();
  });
});
