"use client";

import { useMemo, useState } from "react";
import { useSortableTable } from "@/hooks/useSortableTable";
import ChallengeModal, { type ChallengeActions } from "./ChallengeModal";
import type { Challenge } from "./ChallengePanels";

interface ChallengesManagementProps extends ChallengeActions {
  challenges: Challenge[];
  categoryOptions: string[];
  onToggleChallenge: (id: string, isActive: boolean) => void;
  onDeleteChallenge: (id: string, title: string) => void;
  onToggleDynamicFlags: (id: string, dynamicFlags: boolean) => Promise<void>;
  dynamicFlagsBusyId: string | null;
}

export default function ChallengesManagement({
  challenges,
  categoryOptions,
  onToggleChallenge,
  onDeleteChallenge,
  onToggleDynamicFlags,
  dynamicFlagsBusyId,
  ...actions
}: ChallengesManagementProps) {
  // id null: the window is creating a challenge.
  const [modal, setModal] = useState<{ id: string | null } | null>(null);
  const editing = challenges.find((c) => c.id === modal?.id) ?? null;

  const sortAccessors = useMemo(
    () => ({
      title: (c: Challenge) => c.title,
      category: (c: Challenge) => c.category,
      points: (c: Challenge) => c.points,
      difficulty: (c: Challenge) => c.difficulty,
      solves: (c: Challenge) => c._count.submissions,
      status: (c: Challenge) => c.isActive,
    }),
    [],
  );

  const { sortedData, getSortIndicator, getThProps } = useSortableTable(
    challenges,
    { key: "title", direction: "asc" },
    sortAccessors,
  );

  return (
    <>
      <div
        style={{
          marginBottom: "16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: 600 }}>
          Challenges ({challenges.length})
        </h2>
        <button className="btn" onClick={() => setModal({ id: null })}>
          + Nuevo reto
        </button>
      </div>

      {/* Each column takes the room its words need. */}
      <table className="table" style={{ tableLayout: "auto" }}>
        <thead>
          <tr>
            <th {...getThProps("title", { width: "26%" })}>
              Title{getSortIndicator("title")}
            </th>
            <th {...getThProps("category")}>
              Category{getSortIndicator("category")}
            </th>
            <th {...getThProps("points", { textAlign: "right" })}>
              Pts{getSortIndicator("points")}
            </th>
            <th {...getThProps("difficulty")}>
              Diff{getSortIndicator("difficulty")}
            </th>
            <th {...getThProps("solves", { textAlign: "right" })}>
              Solves{getSortIndicator("solves")}
            </th>
            <th {...getThProps("status")}>
              Status{getSortIndicator("status")}
            </th>
            <th>Container</th>
            <th style={{ textAlign: "right", width: "34%" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedData.map((c) => (
            <tr key={c.id}>
              <td style={{ fontWeight: 500 }}>
                {c.title}
                {c.dynamicFlags && (
                  <span
                    title="Cada equipo tiene su propia flag"
                    style={{
                      marginLeft: "8px",
                      fontSize: "11px",
                      fontWeight: 400,
                      fontFamily: "var(--font-mono)",
                      color: "var(--accent)",
                      border: "1px solid var(--accent)",
                      padding: "1px 6px",
                    }}
                  >
                    flag por equipo
                  </span>
                )}
              </td>
              <td>{c.category}</td>
              <td style={{ textAlign: "right" }}>{c.points}</td>
              <td>{c.difficulty}</td>
              <td style={{ textAlign: "right" }}>{c._count.submissions}</td>
              <td>
                <span
                  style={{
                    color: c.isActive ? "var(--success)" : "var(--danger)",
                    fontSize: "12px",
                  }}
                >
                  {c.isActive ? "Active" : "Inactive"}
                </span>
              </td>
              <td>
                {c.containerConfig ? (
                  <span
                    title={c.containerConfig.imageDigest ?? undefined}
                    style={{
                      fontSize: "12px",
                      fontFamily: "var(--font-mono)",
                      color:
                        c.containerConfig.buildState === "READY"
                          ? "var(--success)"
                          : c.containerConfig.buildState === "FAILED"
                            ? "var(--danger)"
                            : "var(--fg-muted)",
                    }}
                  >
                    {c.containerConfig.buildState}
                  </span>
                ) : (
                  <span style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                    —
                  </span>
                )}
              </td>
              <td>
                <div className="row-actions">
                  <button
                    className="btn btn-sm"
                    onClick={() => setModal({ id: c.id })}
                  >
                    editar
                  </button>
                  {(c.containerConfig || c.dynamicFlags) && (
                    <button
                      className={`btn btn-sm ${c.dynamicFlags ? "btn-selected" : ""}`}
                      disabled={dynamicFlagsBusyId === c.id}
                      title={
                        c.dynamicFlags
                          ? "Pasar a una sola flag para todos"
                          : "Dar a cada equipo su propia flag"
                      }
                      onClick={() =>
                        onToggleDynamicFlags(c.id, !c.dynamicFlags)
                      }
                    >
                      {dynamicFlagsBusyId === c.id
                        ? "…"
                        : c.dynamicFlags
                          ? "flag por equipo: sí"
                          : "flag por equipo: no"}
                    </button>
                  )}
                  <button
                    className="btn btn-sm"
                    onClick={() => onToggleChallenge(c.id, c.isActive)}
                  >
                    {c.isActive ? "desactivar" : "activar"}
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => onDeleteChallenge(c.id, c.title)}
                  >
                    eliminar
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {modal && (
        <ChallengeModal
          challenge={editing}
          categoryOptions={categoryOptions}
          onCreated={(id) => setModal({ id })}
          onClose={() => setModal(null)}
          {...actions}
        />
      )}
    </>
  );
}
