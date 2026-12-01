import { describe, expect, it, vi } from "vitest";
import {
  isSolvedNow,
  markSolved,
  subscribeSolved,
} from "@/lib/terminal/solved";

describe("solved challenges", () => {
  it("remembers the challenge for views mounted later", () => {
    expect(isSolvedNow("a")).toBe(false);
    markSolved("a");
    expect(isSolvedNow("a")).toBe(true);
    expect(isSolvedNow("b")).toBe(false);
  });

  it("notifies views until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSolved(listener);
    markSolved("c");
    unsubscribe();
    markSolved("d");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
