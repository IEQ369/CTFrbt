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

/**
 * The mode from free text (a CSV column), tolerating case, accents and word
 * separators: "Presencial", "in-person" and "VIRTUAL" all resolve.
 * @param value raw value from an imported row
 * @returns the mode, or null when it cannot be resolved
 */
export function normalizeParticipationMode(
  value: unknown,
): ParticipationMode | null {
  if (typeof value !== "string") return null;
  const key = value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s-]+/g, "_");
  if (key === "in_person" || key === "presencial") return "IN_PERSON";
  if (key === "virtual") return "VIRTUAL";
  return null;
}
