import type { ParticipationMode } from "../../prisma/generated/client";

export type { ParticipationMode };

export const PARTICIPATION_MODES = ["IN_PERSON", "VIRTUAL"] as const;

/**
 * The modality when `value` is one of the two valid values.
 * @param value raw value from a request body
 * @returns the mode, or null when invalid or missing
 */
export function parseParticipationMode(
  value: unknown,
): ParticipationMode | null {
  return PARTICIPATION_MODES.find((mode) => mode === value) ?? null;
}
