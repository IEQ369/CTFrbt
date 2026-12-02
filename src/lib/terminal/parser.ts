import type { CommandContext } from "./commands";
import { tokenize } from "./paths";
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
  const [name, ...args] = tokenize(input);
  if (name === undefined) return;
  const cmd = name.toLowerCase();

  // Dynamic import to avoid circular dependencies if needed, or just import registry
  const { COMMAND_REGISTRY } = await import("./commands");

  // Own entries only: "constructor" and the like are not commands.
  const handler = Object.hasOwn(COMMAND_REGISTRY, cmd)
    ? COMMAND_REGISTRY[cmd]
    : undefined;

  if (!handler) {
    ctx.appendOutput(`command not found: ${cmd}`, "error");
    return;
  }

  await handler(args, ctx);
}
