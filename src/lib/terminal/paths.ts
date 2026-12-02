/**
 * The terminal's file tree. It is a closed list of names the player can already
 * see: paths are only compared as text, nothing is executed or read from disk.
 */

export interface Tree {
  categories: string[];
  /** Challenge ids by category. */
  challenges: Record<string, string[]>;
  teams: string[];
}

export type PathKind = "dir" | "file";

export const EMPTY_TREE: Tree = { categories: [], challenges: {}, teams: [] };

/** Splits a line into words. Quotes group words only at the start of one. */
export function tokenize(line: string): string[] {
  return Array.from(line.matchAll(/"([^"]*)(?:"(?=\s|$)|$)|\S+/g), (match) =>
    match[1] !== undefined ? match[1] : match[0],
  );
}

/** Quotes a path so that a name with spaces stays a single word. */
export const quotePath = (path: string) =>
  /\s/.test(path) ? `"${path}"` : path;

export const teamFileName = (name: string) =>
  `${name.replace(/[\s/]+/g, "_")}.txt`;

export function resolvePath(cwd: string, target: string): string {
  const absolute = /^(~(?=\/|$)|\/)/.test(target);
  const parts = absolute ? ["~"] : cwd.split("/").filter(Boolean);
  const rest = absolute ? target.replace(/^~?\/?/, "") : target;
  for (const part of rest.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length > 1) parts.pop();
    } else parts.push(part);
  }
  return parts.join("/");
}

// Own entries only: a category may be called "constructor".
const idsOf = (category: string, tree: Tree) =>
  Object.hasOwn(tree.challenges, category) ? tree.challenges[category] : [];

function childrenOf(
  path: string,
  tree: Tree,
): { name: string; kind: PathKind }[] | null {
  const dirs = (names: string[]) =>
    names.map((name) => ({ name, kind: "dir" as const }));
  const files = (names: string[]) =>
    names.map((name) => ({ name, kind: "file" as const }));

  if (path === "~")
    return [
      ...dirs(["challenges", "teams"]),
      ...files(["rules.txt", "announcements.txt"]),
    ];
  if (path === "~/challenges") return dirs(tree.categories);
  if (path === "~/teams") return files(tree.teams.map(teamFileName));
  const category = tree.categories.find(
    (name) => path === `~/challenges/${name}`,
  );
  if (category === undefined) return null;
  return files(idsOf(category, tree).map((id) => `${id}.txt`));
}

/** What a resolved path is, or null if it does not exist. */
export function kindOf(path: string, tree: Tree): PathKind | null {
  if (childrenOf(path, tree)) return "dir";
  const slash = path.lastIndexOf("/");
  const siblings = childrenOf(path.slice(0, slash), tree);
  const name = path.slice(slash + 1);
  return siblings?.find((child) => child.name === name)?.kind ?? null;
}

const commonPrefix = (words: string[]) =>
  words.reduce((a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(0, i);
  });

/**
 * Tab completion. `input` is the line to show; `options` is non-empty when
 * several names match and there is nothing more to complete.
 */
export function complete(
  line: string,
  cwd: string,
  tree: Tree,
  commands: string[],
): { input: string; options: string[] } {
  const nothing = { input: line, options: [] };
  const words = tokenize(line);
  // Inside an open quote the last word is still being typed.
  const openQuote = /(^|\s)"[^"]*$/.test(line);
  const typing = line !== "" && (openQuote || !/\s$/.test(line));
  const last = typing ? (words.pop() ?? "") : "";
  const head = words.map(quotePath).join(" ");
  const withHead = (tail: string) => (head ? `${head} ${tail}` : tail);

  let base = "";
  let names: { name: string; kind: PathKind }[];
  if (words.length === 0) {
    names = commands.map((name) => ({ name, kind: "file" }));
  } else if (words.length > 1) {
    return nothing;
  } else if (["cd", "ls", "cat"].includes(words[0])) {
    base = last.slice(0, last.lastIndexOf("/") + 1);
    const children = childrenOf(resolvePath(cwd, base), tree) ?? [];
    names =
      words[0] === "cat"
        ? children
        : children.filter((child) => child.kind === "dir");
  } else if (["submit", "hint"].includes(words[0])) {
    const here = tree.categories.find((name) => cwd === `~/challenges/${name}`);
    const categories = here === undefined ? tree.categories : [here];
    names = categories
      .flatMap((name) => idsOf(name, tree))
      .map((name) => ({ name, kind: "file" }));
  } else {
    return nothing;
  }

  const prefix = last.slice(base.length);
  const matches = names.filter((item) => item.name.startsWith(prefix));
  if (matches.length === 0) return nothing;
  if (matches.length === 1) {
    const [{ name, kind }] = matches;
    const path = base + name + (kind === "dir" ? "/" : "");
    // A directory with spaces keeps its quote open, to go on typing the path.
    const tail =
      kind === "dir"
        ? /\s/.test(path)
          ? `"${path}`
          : path
        : `${quotePath(path)} `;
    return { input: withHead(tail), options: [] };
  }
  const shared = base + commonPrefix(matches.map((item) => item.name));
  if (shared.length > last.length)
    return {
      input: withHead(/\s/.test(shared) ? `"${shared}` : shared),
      options: [],
    };
  return {
    input: line,
    options: matches.map((m) => m.name + (m.kind === "dir" ? "/" : "")),
  };
}
