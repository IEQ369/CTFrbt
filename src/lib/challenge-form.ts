/** Form state of the admin challenge window, kept free of React. */

export interface HintValues {
  id?: string;
  content: string;
  cost: number;
  /** Someone already paid for it: cost and existence are fixed. */
  purchased: boolean;
}

export interface ChallengeValues {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
  link: string;
  isActive: boolean;
  flag: string;
  hints: HintValues[];
}

export interface ChallengeSource {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  points: number;
  link?: string | null;
  isActive: boolean;
  flag?: string | null;
  hints?: {
    id: string;
    content: string;
    cost: number;
    _count?: { teamHints: number };
  }[];
}

export type ChallengeTab = "general" | "flag" | "files" | "container";

export const EMPTY_CHALLENGE: ChallengeValues = {
  title: "",
  description: "",
  category: "web",
  difficulty: "easy",
  points: 100,
  link: "",
  isActive: true,
  flag: "",
  hints: [],
};

export function toValues(source: ChallengeSource): ChallengeValues {
  return {
    title: source.title,
    description: source.description,
    category: source.category,
    difficulty: source.difficulty,
    points: source.points,
    link: source.link ?? "",
    isActive: source.isActive,
    flag: source.flag ?? "",
    hints: (source.hints ?? []).map(({ id, content, cost, _count }) => ({
      id,
      content,
      cost,
      purchased: (_count?.teamHints ?? 0) > 0,
    })),
  };
}

/** First problem found and the tab where it can be fixed, or null. */
export function validateChallenge(
  values: ChallengeValues,
  needsFlag: boolean,
): { tab: ChallengeTab; message: string } | null {
  const general = (message: string) => ({ tab: "general" as const, message });
  const flag = (message: string) => ({ tab: "flag" as const, message });
  const validNumber = (n: number) => Number.isInteger(n) && n >= 0;

  if (!values.title.trim()) return general("Escribe un título.");
  if (!values.description.trim()) return general("Escribe una descripción.");
  if (!values.category.trim()) return general("Escribe una categoría.");
  if (!validNumber(values.points))
    return general("Los puntos deben ser un número entero, cero o más.");
  if (values.link && !/^https?:\/\/\S+$/i.test(values.link))
    return general("El enlace debe empezar con http:// o https://.");
  if (needsFlag && !values.flag.trim()) return flag("Escribe la flag.");
  if (values.hints.some((hint) => !hint.content.trim()))
    return flag("Hay una pista sin texto.");
  if (values.hints.some((hint) => !validNumber(hint.cost)))
    return flag("El costo de cada pista debe ser un entero, cero o más.");
  return null;
}

/**
 * Body for the create and update endpoints. The flag is only sent when the
 * challenge has a single one: dynamic and multi-flag keep theirs elsewhere.
 */
export function toPayload(values: ChallengeValues, sendFlag: boolean) {
  const { flag, hints, ...rest } = values;
  return {
    ...rest,
    title: values.title.trim(),
    category: values.category.trim(),
    ...(sendFlag && { flag: flag.trim() }),
    hints: hints.map(({ id, content, cost }) => ({
      ...(id && { id }),
      content,
      cost,
    })),
  };
}
