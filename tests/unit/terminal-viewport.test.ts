import { describe, expect, it } from "vitest";
import { findViewAnchor } from "@/lib/terminal/viewport";
import type { OutputBlock } from "@/lib/terminal/types";

const history = (...types: OutputBlock["type"][]) =>
  types.map((type, i) => ({ id: String(i), type }));

describe("findViewAnchor", () => {
  it("has no anchor for an empty or cleared history", () => {
    expect(findViewAnchor([])).toBeNull();
    expect(findViewAnchor(history("system"))).toBeNull();
  });

  it("anchors a view to the command that opened it", () => {
    expect(findViewAnchor(history("system", "command", "view"))).toBe("1");
  });

  it("moves the anchor to the latest view", () => {
    expect(findViewAnchor(history("command", "view", "command", "view"))).toBe(
      "2",
    );
  });

  it("releases the anchor once another command runs", () => {
    expect(
      findViewAnchor(history("command", "view", "command", "output")),
    ).toBeNull();
    expect(findViewAnchor(history("command", "view", "command"))).toBeNull();
  });

  it("keeps the anchor when output follows the view", () => {
    expect(findViewAnchor(history("command", "view", "output"))).toBe("0");
  });

  it("anchors to the view itself if its command was trimmed", () => {
    expect(findViewAnchor(history("view", "output"))).toBe("0");
  });
});
