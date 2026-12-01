"use client";

import { serverMessage } from "@/lib/server-messages";
import { useEffect, useState, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import LoadingSpinner from "../ui/LoadingSpinner";
import TeamEditModal from "./TeamEditModal";
import TeamIcon from "../ui/TeamIcon";
import { useSortableTable } from "@/hooks/useSortableTable";

export interface Team {
  id: string;
  name: string;
  code: string;
  icon: string;
  color: string;
  score: number;
  createdAt: string;
  updatedAt: string;
  _count: {
    members: number;
  };
}

interface TeamsViewProps {
  onTeamUpdated?: () => void;
}

export default function TeamsView({ onTeamUpdated }: TeamsViewProps) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);

  const sortAccessors = useMemo(
    () => ({
      name: (t: Team) => t.name,
      code: (t: Team) => t.code,
      score: (t: Team) => t.score,
      members: (t: Team) => t._count.members,
      created: (t: Team) => new Date(t.createdAt).getTime(),
    }),
    [],
  );

  const { sortedData, getSortIndicator, getThProps } = useSortableTable(
    teams,
    { key: "name", direction: "asc" },
    sortAccessors,
  );

  const loadTeams = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/teams");
      const data = await res.json();
      setTeams(data.teams || []);
    } catch {
      toast.error("No se pudieron cargar los equipos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  const handleEditTeam = (team: Team) => {
    setEditingTeam(team);
  };

  const handleCloseModal = () => {
    setEditingTeam(null);
  };

  const handleSaveTeam = async (updatedData: {
    name: string;
    icon: string;
    color: string;
    code: string;
  }) => {
    if (!editingTeam) return;

    const res = await fetch(`/api/admin/teams/${editingTeam.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedData),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        serverMessage(data.error, "No se pudo actualizar el equipo"),
      );
    }

    toast.success(`Equipo "${data.team.name}" actualizado`);
    setTeams((currentTeams) =>
      currentTeams.map((t) =>
        t.id === editingTeam.id ? { ...t, ...data.team } : t,
      ),
    );
    onTeamUpdated?.();
  };

  const deleteTeam = async (id: string, name: string) => {
    if (
      !confirm(
        `¿Eliminar el equipo "${name}"? Se borran sus envíos y puntos, y sus miembros quedan sin equipo. No se puede deshacer.`,
      )
    )
      return;

    try {
      const res = await fetch(`/api/admin/teams/${id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(serverMessage(data.error, "No se pudo eliminar el equipo"));
        return;
      }

      toast.success(`Equipo "${name}" eliminado`);
      setTeams((currentTeams) => currentTeams.filter((t) => t.id !== id));
      onTeamUpdated?.();
    } catch {
      toast.error("No se pudo eliminar el equipo");
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div>
      <div
        style={{
          marginBottom: "16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: 600 }}>
          Teams ({teams.length})
        </h2>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th {...getThProps("name")}>Name{getSortIndicator("name")}</th>
            <th {...getThProps("code")}>Code{getSortIndicator("code")}</th>
            <th {...getThProps("score", { textAlign: "right" })}>
              Score{getSortIndicator("score")}
            </th>
            <th {...getThProps("members", { textAlign: "right" })}>
              Members{getSortIndicator("members")}
            </th>
            <th {...getThProps("created")}>
              Created{getSortIndicator("created")}
            </th>
            <th style={{ textAlign: "right", width: "190px" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedData.map((team) => (
            <tr key={team.id}>
              <td style={{ fontWeight: 500 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <TeamIcon name={team.icon} color={team.color} size={18} />
                  <span style={{ color: team.color }}>{team.name}</span>
                </div>
              </td>
              <td>
                <code style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                  {team.code}
                </code>
              </td>
              <td style={{ textAlign: "right" }}>{team.score}</td>
              <td style={{ textAlign: "right" }}>{team._count.members}</td>
              <td style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
                {new Date(team.createdAt).toLocaleDateString()}
              </td>
              <td>
                <div className="row-actions">
                  <button
                    className="btn btn-sm"
                    onClick={() => handleEditTeam(team)}
                  >
                    editar
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => deleteTeam(team.id, team.name)}
                  >
                    eliminar
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <TeamEditModal
        team={editingTeam}
        isOpen={!!editingTeam}
        onClose={handleCloseModal}
        onSave={handleSaveTeam}
      />
    </div>
  );
}
