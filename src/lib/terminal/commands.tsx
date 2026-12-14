import React from "react";
import { TerminalState, TerminalAction, OutputBlock } from "./types";
import ChallengeView, { ChallengeData } from "@/components/ChallengeView";
import { Session } from "next-auth";
import { ScoreboardView } from "@/components/views/ScoreboardView";
import { RulesView } from "@/components/views/RulesView";
import { TeamView } from "@/components/views/TeamView";
import { CategoryView } from "@/components/views/CategoryView";
import TeamIcon from "@/components/ui/TeamIcon";
import { replayIntro } from "@/lib/intro/replay";
import { fetchCached, invalidateCache } from "./cache";
import {
  complete,
  EMPTY_TREE,
  kindOf,
  resolvePath,
  teamFileName,
  tokenize,
  type PathKind,
  type Tree,
} from "./paths";
import { markSolved } from "./solved";

export type CommandContext = {
  state: TerminalState;
  dispatch: React.Dispatch<TerminalAction>;
  appendOutput: (
    content: React.ReactNode | string,
    type?: OutputBlock["type"],
  ) => void;
  clearHistory: () => void;
  session: Session | null;
};

export type CommandHandler = (
  args: string[],
  ctx: CommandContext,
) => Promise<void> | void;

interface ChallengeListing {
  categories: string[];
  challengesByCategory: Record<string, ChallengeData[]>;
  hasTeam?: boolean;
}

interface TeamListing {
  teams: {
    id: string;
    name: string;
    score: number;
    icon?: string;
    color?: string;
  }[];
}

const loadChallenges = async () =>
  (await fetchCached("/api/challenges")) as ChallengeListing;

const loadTeams = async () =>
  ((await fetchCached("/api/leaderboard")) as TeamListing).teams ?? [];

/** Only fetches the branch the path is in. */
async function loadTree(path: string): Promise<Tree> {
  const tree = { ...EMPTY_TREE };
  if (path.startsWith("~/challenges")) {
    const { categories, challengesByCategory } = await loadChallenges();
    tree.categories = categories;
    tree.challenges = Object.fromEntries(
      categories.map((name) => [
        name,
        (challengesByCategory[name] ?? []).map((c) => c.id),
      ]),
    );
  } else if (path.startsWith("~/teams")) {
    tree.teams = (await loadTeams()).map((team) => team.name);
  }
  return tree;
}

export async function completeLine(line: string, cwd: string) {
  const [command = "", argument = ""] = tokenize(line);
  const path = ["submit", "hint"].includes(command)
    ? "~/challenges"
    : resolvePath(cwd, argument);
  const tree = /^\s*\S+\s/.test(line) ? await loadTree(path) : EMPTY_TREE;
  return complete(line, cwd, tree, Object.keys(COMMAND_REGISTRY));
}

/** Resolves the path given to cd, ls or cat, reporting what is wrong. */
async function locate(
  command: string,
  args: string[],
  { state, appendOutput }: CommandContext,
): Promise<{ path: string; kind: PathKind } | null> {
  const fail = (message: string) => {
    appendOutput(`${command}: ${message}`, "error");
    return null;
  };
  if (args.length > 1) return fail("demasiados argumentos");
  const target = args[0] ?? (command === "cd" ? "~" : "");
  if (target.startsWith("-")) return fail(`opción no admitida: ${target}`);
  const path = resolvePath(state.cwd, target);
  let tree: Tree;
  try {
    tree = await loadTree(path);
  } catch {
    return fail("no se pudo consultar el servidor. Prueba de nuevo.");
  }
  const kind = kindOf(path, tree);
  if (!kind)
    return fail(`no existe el archivo o directorio: ${target || path}`);
  // A trailing slash asks for a directory.
  if (kind === "file" && (command === "cd" || target.endsWith("/")))
    return fail(`no es un directorio: ${target}`);
  if (kind === "dir" && command === "cat")
    return fail(`es un directorio: ${target}`);
  return { path, kind };
}

export const COMMAND_REGISTRY: Record<string, CommandHandler> = {
  help: (args, { appendOutput }) => {
    appendOutput(
      <div style={{ lineHeight: "1.6" }}>
        <div>Available Commands:</div>
        <ul
          style={{
            listStyle: "none",
            paddingLeft: "15px",
            margin: "10px 0",
            color: "var(--fg-muted)",
          }}
        >
          <li>
            <span style={{ color: "var(--fg)" }}>help</span> - Show this message
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>clear</span> - Clear terminal
            screen
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>challenges</span> - View
            available CTF challenges
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>intro</span> - Repite la
            entrada
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>logout</span> - End current
            session
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>whoami</span> - Display current
            user info
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>passwd</span> - Change your
            password
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>pwd</span> - Print working
            directory
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>ls</span> - List files and
            directories
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>cd &lt;dir&gt;</span> - Change
            directory
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>cat &lt;file&gt;</span> - View
            file contents
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>scoreboard</span> - View live
            leaderboard
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>rules</span> - View competition
            rules
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>team</span> - View your team
            (leaders can customize icon &amp; color)
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>
              submit &lt;challenge_id&gt; &lt;flag&gt;
            </span>{" "}
            - Submit a flag
          </li>
          <li>
            <span style={{ color: "var(--fg)" }}>
              hint &lt;challenge_id&gt; [n]
            </span>{" "}
            - List or purchase hints
          </li>
        </ul>
      </div>,
      "view",
    );
  },

  clear: (args, { clearHistory }) => {
    clearHistory();
  },

  whoami: (args, { session, appendOutput }) => {
    if (!session?.user) {
      appendOutput("guest (unauthenticated)");
      return;
    }
    appendOutput(
      <div>
        User: <strong>{session.user.alias}</strong>
        <br />
        Team ID: {session.user.teamId || "None"}
      </div>,
    );
  },

  pwd: (args, { state, appendOutput }) => {
    appendOutput(state.cwd);
  },

  ls: async (args, ctx) => {
    const { appendOutput } = ctx;
    const found = await locate("ls", args, ctx);
    if (!found) return;
    const targetPath = found.path;

    if (found.kind === "file") {
      appendOutput(targetPath.split("/").pop() ?? "");
      return;
    }

    if (targetPath === "~") {
      appendOutput(
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "10px",
          }}
        >
          <span style={{ color: "var(--neon-blue)" }}>challenges/</span>
          <span style={{ color: "var(--neon-blue)" }}>teams/</span>
          <span>rules.txt</span>
          <span>announcements.txt</span>
        </div>,
      );
      return;
    }

    if (targetPath === "~/challenges") {
      try {
        const data = await loadChallenges();
        if (data.categories.length === 0) {
          appendOutput("Todavía no hay retos.");
          return;
        }
        appendOutput(
          <div style={{ display: "flex", flexWrap: "wrap", gap: "15px" }}>
            {data.categories.map((c) => (
              <span key={c} style={{ color: "var(--neon-blue)" }}>
                {c}/
              </span>
            ))}
          </div>,
        );
      } catch {
        appendOutput("Error listing challenges", "error");
      }
      return;
    }

    if (targetPath.startsWith("~/challenges/")) {
      const category = targetPath.slice("~/challenges/".length);
      appendOutput(<CategoryView category={category} />, "view");
      return;
    }

    if (targetPath === "~/teams") {
      try {
        const teams = await loadTeams();
        if (teams.length === 0) {
          appendOutput("No files found.");
          return;
        }
        appendOutput(
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "5px",
              color: "var(--neon-cyan)",
            }}
          >
            {teams.map((t) => (
              <span key={t.id}>{teamFileName(t.name)}</span>
            ))}
          </div>,
        );
      } catch {
        appendOutput("Error listing teams", "error");
      }
      return;
    }
  },

  cd: async (args, ctx) => {
    const found = await locate("cd", args, ctx);
    if (found) ctx.dispatch({ type: "SET_CWD", payload: found.path });
  },

  cat: async (args, ctx) => {
    const { appendOutput } = ctx;
    if (!args[0]) {
      appendOutput("cat: falta el archivo", "error");
      return;
    }
    const found = await locate("cat", args, ctx);
    if (!found) return;
    const targetPath = found.path;

    if (targetPath === "~/rules.txt") {
      try {
        const data = (await fetchCached("/api/rules")) as { rules?: string };
        appendOutput(
          <div style={{ whiteSpace: "pre-wrap" }}>
            {data.rules || "No rules have been configured yet."}
          </div>,
          "view",
        );
      } catch {
        appendOutput("Error reading rules.txt", "error");
      }
      return;
    }

    if (targetPath === "~/announcements.txt") {
      try {
        const data = (await fetchCached("/api/announcements")) as {
          announcements?: {
            id: string;
            title: string;
            content: string;
            createdAt: string;
          }[];
        };
        const announcements = data.announcements ?? [];
        if (announcements.length === 0) {
          appendOutput("Todavía no hay anuncios.");
          return;
        }
        appendOutput(
          <div style={{ maxWidth: "700px" }}>
            {announcements.map((a) => (
              <div key={a.id} style={{ marginBottom: "18px" }}>
                <div style={{ color: "var(--neon-cyan)" }}>{a.title}</div>
                <div style={{ color: "var(--fg-dim)", fontSize: "12px" }}>
                  {new Date(a.createdAt).toLocaleString()}
                </div>
                <div style={{ whiteSpace: "pre-wrap", marginTop: "4px" }}>
                  {a.content}
                </div>
              </div>
            ))}
          </div>,
          "view",
        );
      } catch {
        appendOutput("No se pudieron leer los anuncios.", "error");
      }
      return;
    }

    if (targetPath.startsWith("~/challenges/")) {
      const fileName = targetPath.slice(targetPath.lastIndexOf("/") + 1);
      const challengeId = fileName.replace(/\.txt$/, "");
      try {
        const data = await loadChallenges();
        const challenge = Object.values(data.challengesByCategory)
          .flat()
          .find((c) => c.id === challengeId);
        if (!challenge) return;

        appendOutput(
          <div style={{ margin: "16px 0" }}>
            <ChallengeView
              challenge={challenge}
              hasTeam={data.hasTeam}
              onSolved={() => {
                invalidateCache("/api/challenges");
                invalidateCache("/api/leaderboard");
              }}
              onInstanceChanged={() => {
                invalidateCache("/api/challenges");
              }}
            />
          </div>,
          "view",
        );
      } catch {
        appendOutput("Error reading challenge", "error");
      }
      return;
    }

    if (targetPath.startsWith("~/teams/")) {
      try {
        const team = (await loadTeams()).find(
          (t) => `~/teams/${teamFileName(t.name)}` === targetPath,
        );
        if (!team) return;
        appendOutput(
          <div
            style={{
              border: "1px dashed var(--neon-cyan)",
              padding: "10px",
              margin: "10px 0",
            }}
          >
            <h3 style={{ margin: "0 0 10px 0" }}>
              <TeamIcon
                name={team.icon || "GiSpaceship"}
                color={team.color || "var(--fg)"}
                size={18}
              />{" "}
              {team.name}
            </h3>
            <div style={{ color: "var(--neon-amber)" }}>
              Score: {team.score}
            </div>
          </div>,
        );
      } catch {
        appendOutput("Error reading team info", "error");
      }
      return;
    }
  },

  intro: (args, { appendOutput }) => {
    if (replayIntro()) return;
    appendOutput(
      "Tu dispositivo tiene las animaciones desactivadas.",
      "system",
    );
  },

  logout: async (args, { appendOutput }) => {
    const { signOut } = await import("next-auth/react");
    appendOutput("Logging out...");
    await signOut({ redirect: false });
    appendOutput("Session terminated. Redirecting to home...", "system");
    window.location.href = "/";
  },

  scoreboard: (args, { appendOutput }) => {
    appendOutput(<ScoreboardView />, "view");
  },

  rules: (args, { appendOutput }) => {
    appendOutput(<RulesView />, "view");
  },

  team: (args, { appendOutput }) => {
    appendOutput(<TeamView />, "view");
  },

  passwd: async (args, ctx) => {
    if (!ctx.session?.user) {
      ctx.appendOutput(
        "You must be logged in to change your password.",
        "error",
      );
      return;
    }
    if (args[0] !== undefined) {
      ctx.appendOutput("Usage: passwd", "error");
      return;
    }

    const { setTerminalPrompt } = await import("./parser");

    let currentPassword = "";

    setTerminalPrompt(ctx, "Current password: ", "password", (input) => {
      currentPassword = input;
      ctx.appendOutput("Enter new password:");
      setTerminalPrompt(ctx, "New password: ", "password", async (input) => {
        const newPassword = input;
        ctx.appendOutput("Confirm new password:", "system");
        setTerminalPrompt(
          ctx,
          "Confirm password: ",
          "password",
          async (confirm) => {
            if (confirm !== newPassword) {
              ctx.appendOutput("Passwords do not match.", "error");
              return;
            }

            ctx.dispatch({ type: "SET_PROCESSING", payload: true });
            try {
              const res = await fetch("/api/auth/password", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
              });
              const data = await res.json();
              if (!res.ok)
                throw new Error(data.error || "Failed to change password");

              ctx.appendOutput(
                <div style={{ color: "var(--success)" }}>
                  Contraseña cambiada. Vuelve a iniciar sesión.
                </div>,
              );
              // The server already closed every session of this account.
              const { signOut } = await import("next-auth/react");
              await new Promise((resolve) => setTimeout(resolve, 1500));
              await signOut({ callbackUrl: "/auth/signin" });
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : "Unknown error";
              ctx.appendOutput(`Error: ${msg}`, "error");
            } finally {
              ctx.dispatch({ type: "SET_PROCESSING", payload: false });
            }
          },
        );
      });
    });
  },

  challenges: async (args, { appendOutput }) => {
    try {
      const data = (await fetchCached("/api/challenges")) as {
        categories: string[];
        challengesByCategory: Record<
          string,
          {
            id: string;
            title: string;
            difficulty: string;
            points: number;
            isSolved: boolean;
          }[]
        >;
      };

      if (!data.categories || data.categories.length === 0) {
        appendOutput("No challenges available yet.");
        return;
      }

      appendOutput(
        <div style={{ margin: "10px 0" }}>
          <h2
            style={{
              color: "var(--neon-cyan)",
              marginBottom: "16px",
              textTransform: "uppercase",
              letterSpacing: "2px",
            }}
          >
            CTF Challenges
          </h2>
          {data.categories.map((category) => (
            <div key={category} style={{ marginBottom: "20px" }}>
              <h3
                style={{
                  color: "var(--fg)",
                  borderBottom: "1px solid var(--fg-muted)",
                  paddingBottom: "4px",
                  marginBottom: "8px",
                }}
              >
                /challenges/{category}
              </h3>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
                  gap: "10px",
                }}
              >
                {data.challengesByCategory[category].map((c) => (
                  <div
                    key={c.id}
                    style={{
                      border: `1px solid ${c.isSolved ? "var(--fg-muted)" : "var(--gray-600)"}`,
                      padding: "10px",
                      display: "flex",
                      flexDirection: "column",
                      background: "rgba(0,0,0,0.3)",
                    }}
                  >
                    <strong
                      style={{
                        color: c.isSolved
                          ? "var(--fg-muted)"
                          : "var(--gray-300)",
                      }}
                    >
                      {c.title} {c.isSolved && "✓"}
                    </strong>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--neon-amber)",
                        marginTop: "4px",
                      }}
                    >
                      {c.difficulty} | {c.points} pts
                    </div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--gray-400)",
                        marginTop: "8px",
                      }}
                    >
                      Run: `cat challenges/{category}/{c.id}.txt`
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>,
        "view",
      );
    } catch {
      appendOutput("Error loading challenges", "error");
    }
  },

  submit: async (args, ctx) => {
    if (!ctx.session?.user) {
      ctx.appendOutput("You must be logged in to submit flags.", "error");
      return;
    }

    if (args.length !== 2) {
      ctx.appendOutput("Uso: submit <id_del_reto> <flag>", "error");
      return;
    }
    const [challengeId, flag] = args;

    ctx.dispatch({ type: "SET_PROCESSING", payload: true });
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, flag }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");

      if (data.correct) {
        ctx.appendOutput(
          <div style={{ color: "var(--success)" }}>
            {data.alreadySubmitted ? (
              "Esa flag ya estaba registrada."
            ) : (
              <>
                ¡Flag correcta!
                <br />
                Ganaste {data.points} puntos.
              </>
            )}
          </div>,
        );
        invalidateCache("/api/challenges");
        invalidateCache("/api/leaderboard");
        markSolved(challengeId);
      } else {
        ctx.appendOutput(
          <div style={{ color: "var(--neon-amber)" }}>
            [FAILED] Incorrect flag.
          </div>,
        );
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      ctx.appendOutput(`Error: ${msg}`, "error");
    } finally {
      ctx.dispatch({ type: "SET_PROCESSING", payload: false });
    }
  },

  hint: async (args, ctx) => {
    if (!ctx.session?.user) {
      ctx.appendOutput("You must be logged in to view hints.", "error");
      return;
    }

    const challengeId = args[0];
    if (!challengeId) {
      ctx.appendOutput(
        "Usage: hint <challenge_id> — list hints, hint <challenge_id> <n> — purchase hint #n",
        "error",
      );
      return;
    }

    try {
      const res = await fetch(
        `/api/hints?challengeId=${encodeURIComponent(challengeId)}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load hints");

      const hints = (data.hints || []) as {
        id: string;
        cost: number;
        purchased: boolean;
        content: string | null;
      }[];

      if (hints.length === 0) {
        ctx.appendOutput("No hints available for this challenge.");
        return;
      }

      // hint <id> <n> — purchase (or re-show) hint #n
      if (args[1] !== undefined) {
        const index = Number.parseInt(args[1], 10);
        const target = Number.isInteger(index) ? hints[index - 1] : undefined;
        if (!target) {
          ctx.appendOutput(
            `No hint #${args[1]} — this challenge has ${hints.length} hint${hints.length !== 1 ? "s" : ""}.`,
            "error",
          );
          return;
        }

        if (target.purchased) {
          ctx.appendOutput(
            <div style={{ whiteSpace: "pre-wrap" }}>
              <span style={{ color: "var(--fg-dim)" }}>
                Hint {index} (already purchased):{" "}
              </span>
              {target.content}
            </div>,
          );
          return;
        }

        const buyRes = await fetch("/api/hints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hintId: target.id }),
        });
        const buyData = await buyRes.json();
        if (!buyRes.ok) throw new Error(buyData.error || "Purchase failed");

        // Team score changed — drop caches that display it
        invalidateCache("/api/leaderboard");
        invalidateCache("/api/teams");

        ctx.appendOutput(
          <div style={{ whiteSpace: "pre-wrap" }}>
            <span style={{ color: "var(--neon-amber)" }}>
              Hint {index} unlocked
              {buyData.cost > 0 ? ` (-${buyData.cost} pts)` : " (free)"}:{" "}
            </span>
            {buyData.content}
          </div>,
        );
        return;
      }

      // hint <id> — list hints with purchase state
      ctx.appendOutput(
        <div style={{ lineHeight: 1.7 }}>
          {hints.map((h, i) =>
            h.purchased ? (
              <div key={h.id} style={{ whiteSpace: "pre-wrap" }}>
                <span style={{ color: "var(--success)" }}>
                  [{i + 1}] purchased:{" "}
                </span>
                {h.content}
              </div>
            ) : (
              <div key={h.id} style={{ color: "var(--fg-muted)" }}>
                [{i + 1}] locked — {h.cost > 0 ? `${h.cost} pts` : "free"}. Run:
                `hint {challengeId} {i + 1}`
              </div>
            ),
          )}
        </div>,
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      ctx.appendOutput(`Error: ${msg}`, "error");
    }
  },
};
