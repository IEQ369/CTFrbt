import { describe, expect, it } from "vitest";
import {
  EMPTY_CHALLENGE,
  toPayload,
  toValues,
  validateChallenge,
} from "@/lib/challenge-form";

const valid = {
  ...EMPTY_CHALLENGE,
  title: "Reto",
  description: "Texto",
  category: "web",
  flag: "flag{x}",
};
const hint = { content: "a", cost: 1, purchased: false };
const tabOf = (change: object, needsFlag = true) =>
  validateChallenge({ ...valid, ...change }, needsFlag)?.tab;

describe("validateChallenge", () => {
  it("accepts a complete challenge", () => {
    expect(validateChallenge(valid, true)).toBeNull();
  });

  it("points to the tab that holds the problem", () => {
    expect(tabOf({ title: " " })).toBe("general");
    expect(tabOf({ description: "" })).toBe("general");
    expect(tabOf({ category: EMPTY_CHALLENGE.category })).toBe("general");
    expect(tabOf({ points: 1.5 })).toBe("general");
    expect(tabOf({ points: NaN })).toBe("general");
    expect(tabOf({ link: "javascript:alert(1)" })).toBe("general");
    expect(tabOf({ flag: " " })).toBe("flag");
    expect(tabOf({ hints: [{ ...hint, content: " " }] })).toBe("flag");
    expect(tabOf({ hints: [{ ...hint, cost: -1 }] })).toBe("flag");
  });

  it("does not ask for a flag the platform would ignore", () => {
    expect(tabOf({ flag: "" }, false)).toBeUndefined();
  });
});

describe("toValues and toPayload", () => {
  it("marks purchased hints and keeps hint ids", () => {
    const values = toValues({
      ...valid,
      link: null,
      flag: null,
      hints: [
        { id: "1", content: "a", cost: 5, _count: { teamHints: 2 } },
        { id: "2", content: "b", cost: 0 },
      ],
    });
    expect(values.hints.map((h) => h.purchased)).toEqual([true, false]);
    expect(values.link).toBe("");
    expect(toPayload(values, false).hints).toEqual([
      { id: "1", content: "a", cost: 5 },
      { id: "2", content: "b", cost: 0 },
    ]);
  });

  it("sends the flag only when the challenge has a single one", () => {
    expect(toPayload(valid, true)).toHaveProperty("flag", "flag{x}");
    expect(toPayload(valid, false)).not.toHaveProperty("flag");
  });

  it("creates new hints without an id", () => {
    expect(toPayload({ ...valid, hints: [hint] }, true).hints).toEqual([
      { content: "a", cost: 1 },
    ]);
  });
});

describe("per-team flags in the window", () => {
  const dynamic = { ...valid, flag: "" };

  it("asks for content unless each team gets its own flag", () => {
    expect(validateChallenge(dynamic, false, true)?.tab).toBe("flag");
    expect(
      validateChallenge({ ...dynamic, dynamicFlags: true }, false, true),
    ).toBeNull();
    expect(
      validateChallenge({ ...dynamic, flagContent: "cookies" }, false, true),
    ).toBeNull();
  });

  it("only allows what the server accepts inside the braces", () => {
    const bad = { ...dynamic, flagContent: "con espacio{}" };
    expect(validateChallenge(bad, false, true)?.message).toMatch(/letras/);
    // A static challenge keeps its full flag and ignores the content.
    expect(
      validateChallenge({ ...valid, flagContent: bad.flagContent }, true),
    ).toBeNull();
  });

  it("reads the toggle and content from the stored challenge", () => {
    const values = toValues({
      ...valid,
      hints: [],
      dynamicFlags: true,
      containerConfig: { flagContent: "cookies" },
    });
    expect(values).toMatchObject({
      dynamicFlags: true,
      flagContent: "cookies",
    });
    expect(toValues({ ...valid, hints: [] })).toMatchObject({
      dynamicFlags: false,
      flagContent: "",
    });
  });

  it("sends the toggle only for dynamic challenges and never the content", () => {
    const values = { ...dynamic, dynamicFlags: true, flagContent: "x" };
    expect(toPayload(values, false, true)).toHaveProperty("dynamicFlags", true);
    expect(toPayload(values, false, false)).not.toHaveProperty("dynamicFlags");
    expect(toPayload(values, false, true)).not.toHaveProperty("flagContent");
  });
});
