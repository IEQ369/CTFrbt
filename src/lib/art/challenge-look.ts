/**
 * Which drawing and which color each challenge gets.
 *
 * The drawings live in `challenge-icons.json`: the outline (`d`) of 24 icons
 * from `react-icons/gi`, copied so that opening a challenge does not download
 * the whole icon pack.
 */
export const CHALLENGE_ART = [
  "GiSpikedDragonHead",
  "GiDaemonSkull",
  "GiSeaSerpent",
  "GiWolfHead",
  "GiNinjaHead",
  "GiOni",
  "GiRaven",
  "GiSamuraiHelmet",
  "GiOctopus",
  "GiSpiderAlt",
  "GiHydra",
  "GiCrownedSkull",
  "GiDragonSpiral",
  "GiDiabloSkull",
  "GiSnakeBite",
  "GiSharpedTeethSkull",
  "GiGrimReaper",
  "GiMechaMask",
  "GiGasMask",
  "GiDoubleDragon",
  "GiDragonHead",
  "GiAlienSkull",
  "GiDevilMask",
  "GiSpectre",
];

const CATEGORY_COLORS: Record<string, string> = {
  forensics: "#ff2e63",
  crypto: "#ffb000",
  cryptography: "#ffb000",
  web: "#2fd36f",
  reversing: "#3da9ff",
  reverse: "#3da9ff",
  osint: "#b48cff",
  mobile: "#2fd9d0",
  pwn: "#ff7a3d",
  blockchain: "#e8e36a",
};
const OTHER_COLORS = ["#ff8fc7", "#9be564", "#8fb8ff", "#ffc48f"];

const LEVELS = [
  /^(intro|easy|f[aá]cil)/i,
  /^(med|normal)/i,
  /^(hard|dif|insane)/i,
];

/** 1 to 3; 0 for a difficulty the admins named some other way. */
export const difficultyLevel = (difficulty: string): number =>
  LEVELS.findIndex((names) => names.test(difficulty.trim())) + 1;

function hash(text: string): number {
  let value = 0;
  for (const char of text)
    value = (value * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return value;
}

export function categoryColor(category: string): string {
  const name = category.trim().toLowerCase();
  return (
    CATEGORY_COLORS[name] ?? OTHER_COLORS[hash(name) % OTHER_COLORS.length]
  );
}

/**
 * The drawing of one challenge, the same for everyone. Challenges do not share
 * a drawing until all of them are taken.
 */
export function challengeArt(id: string, allIds: string[]): string {
  const taken = new Set<number>();
  const total = CHALLENGE_ART.length;
  for (const other of [...new Set([...allIds, id])].sort()) {
    if (taken.size === total) taken.clear();
    let slot = hash(other) % total;
    while (taken.has(slot)) slot = (slot + 1) % total;
    if (other === id) return CHALLENGE_ART[slot];
    taken.add(slot);
  }
  return CHALLENGE_ART[0];
}

/** The outline each challenge is drawn with, by challenge id. */
export function challengeArtPaths(
  byCategory: Record<string, { id: string }[]>,
  icons: Record<string, string>,
): Record<string, string> {
  const ids = Object.values(byCategory)
    .flat()
    .map((c) => c.id);
  return Object.fromEntries(
    ids.map((id) => [id, icons[challengeArt(id, ids)]]),
  );
}
