import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeLine, type CommandContext } from "@/lib/terminal/commands";
import { invalidateCache } from "@/lib/terminal/cache";
import { parseCommand } from "@/lib/terminal/parser";

const listing = {
  categories: ["web", "crypto"],
  challengesByCategory: {
    web: [{ id: "web-01", title: "Web" }],
    crypto: [{ id: "rsa", title: "RSA" }],
  },
};
let fetchMock: ReturnType<typeof vi.fn>;

async function run(line: string, cwd = "~/challenges") {
  const appendOutput = vi.fn();
  const dispatch = vi.fn();
  await parseCommand(line, {
    state: { cwd, inputMode: "command" },
    session: { user: { id: "u" } },
    appendOutput,
    dispatch,
    clearHistory: vi.fn(),
  } as unknown as CommandContext);
  return {
    cwd: dispatch.mock.calls.find(([a]) => a.type === "SET_CWD")?.[0].payload,
    errors: appendOutput.mock.calls
      .filter(([, type]) => type === "error")
      .map(([text]) => text as string),
    views: appendOutput.mock.calls.filter(([, type]) => type === "view").length,
  };
}

beforeEach(() => {
  invalidateCache("/api/challenges");
  invalidateCache("/api/leaderboard");
  fetchMock = vi.fn(async (url: string) =>
    Response.json(
      url === "/api/challenges"
        ? listing
        : { teams: [{ id: "t", name: "Los Pinos", score: 0 }] },
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("terminal commands", () => {
  it.each([
    ["cd crypto", "~/challenges/crypto"],
    ["cd crypto/", "~/challenges/crypto"],
    ["cd", "~"],
    ["cd ..", "~"],
    ["cd ../teams", "~/teams"],
  ])("%s enters %s", async (line, expected) => {
    expect((await run(line)).cwd).toBe(expected);
  });

  it.each([
    "cd cyrpt",
    "cd crypt",
    "cd Crypto",
    "cd web/web-01.txt",
    "cd web/nope",
    "cd web crypto",
    "cd -",
    "cd ~/teams/Los_Pinos.txt",
    "cd ~/rules.txt",
  ])("%s stays where it was and says why", async (line) => {
    const result = await run(line);
    expect(result.cwd).toBeUndefined();
    expect(result.errors).toHaveLength(1);
  });

  it.each([
    "ls nope",
    "ls -la",
    "ls web crypto",
    "cat",
    "cat web",
    "cat nope.txt",
    "cat crypto/web-01.txt",
    "cat web/web-01.txt/",
    "submit rsa",
    "submit rsa a b",
    "constructor",
    "__proto__",
    "toString",
    "nope",
  ])("%s only prints an error", async (line) => {
    const result = await run(line);
    expect(result.errors).toHaveLength(1);
    expect(result.views).toBe(0);
  });

  it("opens existing categories and challenges", async () => {
    expect((await run("ls web")).views).toBe(1);
    expect((await run("ls", "~/challenges/web")).views).toBe(1);
    expect((await run("cat web/web-01.txt")).views).toBe(1);
  });

  it("does not move when the server cannot be asked", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await run("cd crypto");
    expect(result.cwd).toBeUndefined();
    expect(result.errors).toHaveLength(1);
  });

  it("completes with the names of the server, even on the first Tab", async () => {
    expect((await completeLine("cd cr", "~/challenges")).input).toBe(
      "cd crypto/",
    );
    expect((await completeLine("cat L", "~/teams")).input).toBe(
      "cat Los_Pinos.txt ",
    );
    expect((await completeLine("submit r", "~")).input).toBe("submit rsa ");
  });

  it("asks the server nothing to complete a command name", async () => {
    expect((await completeLine("whoa", "~")).input).toBe("whoami ");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
