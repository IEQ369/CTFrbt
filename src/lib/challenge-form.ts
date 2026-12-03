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
  /** Dynamic only: each team gets its own flag (Willy's per-team flags). */
  dynamicFlags: boolean;
  /** Dynamic only: text inside the braces, stored with the container. */
  flagContent: string;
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
  dynamicFlags?: boolean;
  containerConfig?: { flagContent?: string | null } | null;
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
  dynamicFlags: false,
  flagContent: "",
};

/** What the platform accepts inside the braces of a generated flag. */
export const FLAG_CONTENT_RE = /^[a-zA-Z0-9_-]+$/;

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
    dynamicFlags: source.dynamicFlags ?? false,
    flagContent: source.containerConfig?.flagContent ?? "",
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
  dynamic = false,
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
  const content = values.flagContent.trim();
  if (dynamic && content && !FLAG_CONTENT_RE.test(content))
    return flag("El contenido de la flag solo admite letras, números, - y _.");
  if (dynamic && !values.dynamicFlags && !content)
    return flag("Escribe el contenido de la flag o activa la flag por equipo.");
  if (values.hints.some((hint) => !hint.content.trim()))
    return flag("Hay una pista sin texto.");
  if (values.hints.some((hint) => !validNumber(hint.cost)))
    return flag("El costo de cada pista debe ser un entero, cero o más.");
  return null;
}

/**
 * Body for the create and update endpoints. The flag is only sent when the
 * challenge has a single one: dynamic and multi-flag keep theirs elsewhere.
 * The flag content goes to the container, never in this body.
 */
export function toPayload(
  values: ChallengeValues,
  sendFlag: boolean,
  dynamic = false,
) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { flag, hints, dynamicFlags, flagContent, ...rest } = values;
  return {
    ...rest,
    title: values.title.trim(),
    category: values.category.trim(),
    ...(sendFlag && { flag: flag.trim() }),
    ...(dynamic && { dynamicFlags }),
    hints: hints.map(({ id, content, cost }) => ({
      ...(id && { id }),
      content,
      cost,
    })),
  };
}
