export type UserFilter = "all" | "admin" | "no-team";

// Ignores case and accents, so "jose" finds "José".
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Users whose alias or name contains the query, within the filter. */
export function filterUsers<
  T extends { alias: string; name: string; isAdmin: boolean; team: unknown },
>(users: T[], query: string, filter: UserFilter): T[] {
  const needle = fold(query);
  return users.filter(
    (user) =>
      (filter !== "admin" || user.isAdmin) &&
      (filter !== "no-team" || !user.team) &&
      (fold(user.alias).includes(needle) || fold(user.name).includes(needle)),
  );
}

const LOG_COLORS: Record<string, string> = {
  CHALLENGE_SOLVE: "var(--success)",
  EVENT_PAUSED: "var(--warning)",
  EVENT_PAUSE_ADJUSTED: "var(--warning)",
  EVENT_RESUMED: "var(--accent)",
  FOREIGN_FLAG_SUBMIT: "var(--danger)",
};

export const logColor = (type: string) => LOG_COLORS[type] ?? "var(--fg-muted)";
