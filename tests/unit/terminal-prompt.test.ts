import { afterEach, describe, expect, it, vi } from "vitest";
import type { CommandContext } from "@/lib/terminal/commands";
import {
  answerPrompt,
  clearTerminalPrompt,
  hasActivePrompt,
  promptEcho,
  setTerminalPrompt,
} from "@/lib/terminal/parser";

const ctx = { dispatch: vi.fn() } as unknown as CommandContext;

afterEach(() => clearTerminalPrompt(ctx));

describe("terminal prompts", () => {
  it("never echoes a password", () => {
    expect(promptEcho("New password: ", "password", "s3cret")).toBe(
      "New password: ",
    );
  });

  it("echoes the answer to an ordinary prompt", () => {
    expect(promptEcho("Name: ", "prompt", "isai")).toBe("Name: isai");
  });

  it("hands the typed input to the prompt unchanged, once", () => {
    const callback = vi.fn();
    setTerminalPrompt(ctx, "Password: ", "password", callback);
    answerPrompt(' a"b ', ctx);
    answerPrompt("again", ctx);
    expect(callback).toHaveBeenCalledExactlyOnceWith(' a"b ');
    expect(hasActivePrompt()).toBe(false);
  });

  it("drops the answer handler when the prompt is cancelled", () => {
    const callback = vi.fn();
    setTerminalPrompt(ctx, "Password: ", "password", callback);
    expect(hasActivePrompt()).toBe(true);
    clearTerminalPrompt(ctx);
    answerPrompt("scoreboard", ctx);
    expect(callback).not.toHaveBeenCalled();
  });

  it("keeps a follow-up prompt opened by the answer", () => {
    const second = vi.fn();
    setTerminalPrompt(ctx, "Current: ", "password", () =>
      setTerminalPrompt(ctx, "New: ", "password", second),
    );
    answerPrompt("old", ctx);
    expect(hasActivePrompt()).toBe(true);
    answerPrompt("new", ctx);
    expect(second).toHaveBeenCalledExactlyOnceWith("new");
  });
});
