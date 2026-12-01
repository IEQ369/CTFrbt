import { describe, expect, it } from "vitest";
import {
  complete,
  kindOf,
  quotePath,
  resolvePath,
  teamFileName,
  tokenize,
} from "@/lib/terminal/paths";

const tree = {
  categories: ["web", "crypto", "crypt-old", "red team", "constructor"],
  challenges: {
    web: ["web-01", "web-02"],
    crypto: ["rsa"],
    "red team": ["r1"],
  },
  teams: ["Los Pinos", "a/b"],
};

describe("tokenize", () => {
  it("splits words and groups quoted ones", () => {
    expect(tokenize("  cd   web ")).toEqual(["cd", "web"]);
    expect(tokenize('cd "~/challenges/red team"')).toEqual([
      "cd",
      "~/challenges/red team",
    ]);
    expect(tokenize('cd "red te')).toEqual(["cd", "red te"]);
    expect(tokenize("   ")).toEqual([]);
  });

  it("keeps quotes inside a flag", () => {
    expect(tokenize('submit rsa flag{a"b"c}')).toEqual([
      "submit",
      "rsa",
      'flag{a"b"c}',
    ]);
  });
});

describe("resolvePath", () => {
  it.each([
    ["~", "challenges", "~/challenges"],
    ["~/challenges", "web/", "~/challenges/web"],
    ["~/challenges/web", "..", "~/challenges"],
    ["~/challenges/web", "../crypto", "~/challenges/crypto"],
    ["~", "../../..", "~"],
    ["~/teams", "~", "~"],
    ["~/teams", "/", "~"],
    ["~/teams", "/challenges", "~/challenges"],
    ["~/teams", "~/challenges/./web", "~/challenges/web"],
    ["~/teams", "", "~/teams"],
    ["~", "~web", "~/~web"],
  ])("from %s, %s is %s", (cwd, target, expected) => {
    expect(resolvePath(cwd, target)).toBe(expected);
  });
});

describe("kindOf", () => {
  it.each([
    "~",
    "~/challenges",
    "~/teams",
    "~/challenges/web",
    "~/challenges/red team",
  ])("%s is a directory", (path) => expect(kindOf(path, tree)).toBe("dir"));

  it.each([
    "~/rules.txt",
    "~/announcements.txt",
    "~/challenges/web/web-01.txt",
    "~/teams/Los_Pinos.txt",
    "~/teams/a_b.txt",
  ])("%s is a file", (path) => expect(kindOf(path, tree)).toBe("file"));

  it.each([
    "~/challenges/crypt",
    "~/challenges/cyrpt",
    "~/challenges/Web",
    "~/challenges/web/rsa.txt",
    "~/challenges/web/web-01",
    "~/challenges/web/a/b",
    "~/rules.txt/x",
    "~/nope",
    "~/__proto__",
    "~/challenges/__proto__",
    "~/challenges/toString",
    "~/etc/passwd",
  ])("%s does not exist", (path) => expect(kindOf(path, tree)).toBeNull());

  it("has no inherited content in a category named like a property", () => {
    expect(kindOf("~/challenges/constructor", tree)).toBe("dir");
    expect(kindOf("~/challenges/constructor/name.txt", tree)).toBeNull();
  });
});

describe("complete", () => {
  const run = (line: string, cwd = "~/challenges") =>
    complete(line, cwd, tree, ["cat", "cd", "clear", "submit"]);

  it.each([
    ["cd w", "cd web/"],
    ["cd crypto", "cd crypto/"],
    ["cd cry", "cd crypt"],
    ["cd ~/chal", "cd ~/challenges/"],
    ["cd ../te", "cd ../teams/"],
    ["cat web/web-01", "cat web/web-01.txt "],
    ["cat web/w", "cat web/web-0"],
    ["cd re", 'cd "red team/'],
    ['cat "red team/r', 'cat "red team/r1.txt" '],
    ["cle", "clear "],
    ["su", "submit "],
    ["submit r", "submit r"],
    ["submit rs", "submit rsa "],
  ])("%s becomes %s", (line, expected) => {
    expect(run(line).input).toBe(expected);
  });

  it("lists the names when there is nothing more to complete", () => {
    expect(run("cd crypt").options).toEqual(["crypto/", "crypt-old/"]);
    expect(run("c").options).toEqual(["cat", "cd", "clear"]);
  });

  it("offers only directories to cd", () => {
    expect(run("cd ", "~").options).toEqual(["challenges/", "teams/"]);
    expect(run("cd w", "~/challenges/web").input).toBe("cd w");
  });

  it("offers only the challenges of the current category to submit", () => {
    expect(run("submit ", "~/challenges/web")).toEqual({
      input: "submit web-0",
      options: [],
    });
  });

  it.each(["cd nope", "cd nope/x", "whoami x", "cd web x"])(
    "leaves %s alone",
    (line) => expect(run(line)).toEqual({ input: line, options: [] }),
  );
});

describe("names", () => {
  it("builds one safe file name per team", () => {
    expect(teamFileName("Los Pinos")).toBe("Los_Pinos.txt");
    expect(teamFileName("a/b")).toBe("a_b.txt");
  });

  it("quotes only what needs it", () => {
    expect(quotePath("~/x")).toBe("~/x");
    expect(quotePath("~/x y")).toBe('"~/x y"');
  });
});
