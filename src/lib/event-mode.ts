// Relative imports: scripts/event-mode.ts runs this file outside Next.
import { prisma, type Prisma } from "./prisma";

export type EventMode = "TEAMS" | "INDIVIDUAL";

/** The requested change is not allowed while the event is individual. */
export class IndividualModeError extends Error {
  constructor(message = "Not available in an individual event") {
    super(message);
  }
}

function parseMode(mode: string | undefined): EventMode {
  return mode === "INDIVIDUAL" ? "INDIVIDUAL" : "TEAMS";
}

export async function getEventMode(): Promise<EventMode> {
  const settings = await prisma.eventSettings.findUnique({ where: { id: 1 } });
  return parseMode(settings?.mode);
}

/**
 * Reads the mode and keeps it from changing until the transaction ends, so an
 * account can never be created under the rules of the other mode.
 */
export async function lockEventMode(
  tx: Prisma.TransactionClient,
): Promise<EventMode> {
  const rows = await tx.$queryRaw<{ mode: string }[]>`
    SELECT "mode" FROM "EventSettings" WHERE "id" = 1 FOR SHARE`;
  return parseMode(rows[0]?.mode);
}
