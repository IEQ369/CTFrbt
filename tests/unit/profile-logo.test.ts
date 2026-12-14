import * as icons from "react-icons/gi";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ICON,
  findIcon,
  iconPath,
  loadIconPath,
  loadIcons,
  visibleAccent,
} from "@/lib/art/gi-icons";

const names = Object.keys(icons).filter((name) => name.startsWith("Gi"));

describe("profile logo", () => {
  it("can draw every icon of the picker", async () => {
    const pack = await loadIcons();
    expect(names.length).toBeGreaterThan(4000);
    for (const name of names) {
      const icon = findIcon(pack, name);
      expect(icon && iconPath(icon), name).toMatch(/^M[^a-z]/i);
    }
  });

  it("draws the default logo for a name that is not an icon", async () => {
    const pack = await loadIcons();
    const fallback = await loadIconPath(DEFAULT_ICON);
    for (const name of ["constructor", "toString", "__proto__", "GiNada", ""]) {
      expect(findIcon(pack, name), name).toBeNull();
      expect(await loadIconPath(name)).toBe(fallback);
    }
  });

  it("lightens only the colors that would hide black text", () => {
    expect(visibleAccent("#ffb000")).toBe("#ffb000");
    expect(visibleAccent("#000000")).toContain("white");
    expect(visibleAccent("red")).toBe("#ffffff");
  });
});
