import type { CommandContext } from "./commands";
import type { InputMode } from "./types";

// A simple mechanism to hold state during multi-step prompts (like login)
let activePromptCallback: ((input: string) => void) | null = null;

export const setTerminalPrompt = (
  ctx: CommandContext,
  prefix: string,
  mode: "prompt" | "password",
  callback: (input: string) => void,
) => {
  ctx.dispatch({ type: "SET_PROMPT_PREFIX", payload: prefix });
  ctx.dispatch({ type: "SET_INPUT_MODE", payload: mode });
  activePromptCallback = callback;
};

export const clearTerminalPrompt = (ctx: CommandContext) => {
  ctx.dispatch({ type: "SET_PROMPT_PREFIX", payload: "" });
  ctx.dispatch({ type: "SET_INPUT_MODE", payload: "command" });
  activePromptCallback = null;
};

export const hasActivePrompt = () => activePromptCallback !== null;

/** Hands typed input to the open prompt (like a password). */
export function answerPrompt(input: string, ctx: CommandContext) {
  const callback = activePromptCallback;
  // Cleared first: the callback may open the next prompt.
  clearTerminalPrompt(ctx);
  callback?.(input);
}

/** Echo of a prompt answer. Passwords never reach the history. */
export const promptEcho = (
  prefix: string,
  mode: InputMode,
  input: string,
): string => (mode === "password" ? prefix : `${prefix}${input}`);

export async function parseCommand(input: string, ctx: CommandContext) {
  // Parse standard commands
  const parts = input.trim().match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  if (parts.length === 0) return;

  const cmd = (parts[0] as string).toLowerCase();
  const args = parts
    .slice(1)
    .map((arg) => (arg as string).replace(/^"|"$/g, "")); // Strip quotes

  // Dynamic import to avoid circular dependencies if needed, or just import registry
  const { COMMAND_REGISTRY } = await import("./commands");

  const handler = COMMAND_REGISTRY[cmd];

  if (!handler) {
    ctx.appendOutput(`command not found: ${cmd}`, "error");
    return;
  }

  await handler(args, ctx);
}
