import type { Prisma } from "../../prisma/generated/client";
import { isValidPoints } from "./validation";

export interface HintInput {
  id?: string;
  content: string;
  cost: number;
}

const MAX_HINTS = 50;
const MAX_HINT_LENGTH = 8000;

/** Validated hints, or null when the payload is malformed. */
export function parseHints(value: unknown): HintInput[] | null {
  if (!Array.isArray(value) || value.length > MAX_HINTS) return null;
  const hints: HintInput[] = [];
  const ids = new Set<string>();
  for (const item of value as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const { id, content, cost } = item as Record<string, unknown>;
    if (
      typeof content !== "string" ||
      !content.trim() ||
      content.length > MAX_HINT_LENGTH ||
      typeof cost !== "number" ||
      !isValidPoints(cost)
    )
      return null;
    if (id !== undefined) {
      if (typeof id !== "string" || ids.has(id)) return null;
      ids.add(id);
    }
    hints.push({ id: id as string | undefined, content, cost });
  }
  return hints;
}

export class HintConflictError extends Error {}

/**
 * Replaces a challenge's hints. A purchased hint was already paid for: its
 * text can be corrected, but it cannot be removed nor change its cost.
 */
export async function replaceHints(
  tx: Prisma.TransactionClient,
  challengeId: string,
  hints: HintInput[],
): Promise<void> {
  // A purchase references its hint, so locking the rows makes a concurrent
  // one wait instead of slipping in after the check below.
  await tx.$queryRaw`SELECT "id" FROM "Hint" WHERE "challengeId" = ${challengeId} FOR UPDATE`;
  const current = await tx.hint.findMany({
    where: { challengeId },
    include: { _count: { select: { teamHints: true } } },
  });
  const incoming = new Map(hints.flatMap((h) => (h.id ? [[h.id, h]] : [])));

  for (const hint of current) {
    const next = incoming.get(hint.id);
    if (hint._count.teamHints > 0 && next?.cost !== hint.cost)
      throw new HintConflictError(
        "A purchased hint cannot be removed or change its cost",
      );
    incoming.delete(hint.id);
  }
  if (incoming.size > 0)
    throw new HintConflictError(
      "A hint no longer exists. Reload and try again",
    );

  const keep = hints.flatMap((h) => (h.id ? [h.id] : []));
  await tx.hint.deleteMany({ where: { challengeId, id: { notIn: keep } } });
  for (const { id, content, cost } of hints) {
    if (id) await tx.hint.update({ where: { id }, data: { content, cost } });
    else await tx.hint.create({ data: { challengeId, content, cost } });
  }
}
