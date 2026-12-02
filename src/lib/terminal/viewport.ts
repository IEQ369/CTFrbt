import type { OutputBlock } from "./types";

type Block = Pick<OutputBlock, "id" | "type">;

/**
 * Block the terminal should place at the top of the visible area: the command
 * that opened the latest view. Null means the latest command printed ordinary
 * output, so the terminal follows the end of the history instead.
 */
export function findViewAnchor(history: readonly Block[]): string | null {
  let firstView: string | null = null;
  for (let i = history.length - 1; i >= 0; i--) {
    const block = history[i];
    if (block.type === "command") return firstView ? block.id : null;
    if (block.type === "view") firstView = block.id;
  }
  return firstView;
}
