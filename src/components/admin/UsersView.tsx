"use client";

import { serverMessage } from "@/lib/server-messages";
import { useEffect, useState, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import LoadingSpinner from "../ui/LoadingSpinner";
import { useSortableTable } from "@/hooks/useSortableTable";
import { filterUsers, type UserFilter } from "@/lib/admin-view";
import UserModal, { type UserFormValues } from "./UserModal";
import ImportUsersModal from "./ImportUsersModal";
import ResendCredentialsModal from "./ResendCredentialsModal";

interface User {
  id: string;
  alias: string;
  name: string;
  isAdmin: boolean;
  isTeamLeader: boolean;
  participationMode: string;
  teamId: string | null;
  createdAt: string;
  updatedAt: string;
  team: {
    id: string;
    name: string;
  } | null;
  _count: {
    submissions: number;
    scores: number;
  };
}

interface Team {
  id: string;
  name: string;
}

interface UsersViewProps {
  currentUserId?: string;
  onUserUpdated?: () => void;
}

export default function UsersView({
  currentUserId,
  onUserUpdated,
}: UsersViewProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  // null: closed, "new": creating, otherwise the user being edited.
  const [modal, setModal] = useState<User | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [credentialsFor, setCredentialsFor] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");

  const visibleUsers = useMemo(
    () => filterUsers(users, query, filter),
    [users, query, filter],
  );

  const sortAccessors = useMemo(
    () => ({
      alias: (u: User) => u.alias,
      name: (u: User) => u.name,
      participationMode: (u: User) => u.participationMode,
      isAdmin: (u: User) => u.isAdmin,
      isTeamLeader: (u: User) => u.isTeamLeader,
      team: (u: User) => u.team?.name ?? null,
      submissions: (u: User) => u._count.submissions,
      scores: (u: User) => u._count.scores,
    }),
    [],
  );

  const { sortedData, getSortIndicator, getThProps } = useSortableTable(
    visibleUsers,
    { key: "alias", direction: "asc" },
    sortAccessors,
  );

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();
      setUsers(data.users || []);
    } catch {
      toast.error("No se pudieron cargar los usuarios");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTeams = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/teams");
      if (res.ok) {
        const data = await res.json();
        setTeams(data.teams || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  const saveUser = async (values: UserFormValues): Promise<string | null> => {
    const editing = modal !== null && modal !== "new" ? modal : null;
    try {
      const res = editing
        ? await fetch(`/api/admin/users/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: values.name,
              isAdmin: values.isAdmin,
              isTeamLeader: values.isTeamLeader,
              participationMode: values.participationMode,
              teamId: values.teamId,
              ...(values.password ? { password: values.password } : {}),
            }),
          })
        : await fetch("/api/admin/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...values,
              teamId: values.teamId || undefined,
            }),
          });
      const data = await res.json();
      if (!res.ok)
        return serverMessage(data.error, "No se pudo guardar el usuario.");

      if (editing) {
        setUsers((current) =>
          current.map((u) =>
            u.id === editing.id ? { ...u, ...data.user } : u,
          ),
        );
        toast.success(`Usuario "${data.user.alias}" actualizado`);
      } else {
        toast.success(`Usuario "${data.user.alias}" creado`);
        loadUsers();
      }
      onUserUpdated?.();
      return null;
    } catch {
      return "No se pudo conectar con el servidor. Prueba de nuevo.";
    }
  };

  const deleteUser = async (id: string, alias: string) => {
    if (id === currentUserId) {
      toast.error("No puedes eliminar tu propia cuenta");
      return;
    }
    if (!confirm(`¿Eliminar el usuario "${alias}"? No se puede deshacer.`))
      return;

    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo eliminar el usuario"),
        );
        return;
      }

      toast.success(`Usuario "${alias}" eliminado`);
      setUsers(users.filter((u) => u.id !== id));
      onUserUpdated?.();
    } catch {
      toast.error("No se pudo eliminar el usuario");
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
          Users (
          {visibleUsers.length === users.length
            ? users.length
            : `${visibleUsers.length} de ${users.length}`}
          )
        </h2>
        <div style={{ display: "flex", gap: "8px" }}>
          <button className="btn" onClick={() => setImporting(true)}>
            + Importar CSV
          </button>
          <button className="btn" onClick={() => setModal("new")}>
            + Nuevo usuario
          </button>
        </div>
      </div>

      <div
        style={{
          marginBottom: "16px",
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <input
          type="search"
          className="form-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por alias o nombre"
          aria-label="Buscar por alias o nombre"
          style={{ flex: "1 1 240px", width: "auto" }}
        />
        <select
          className="form-input"
          value={filter}
          onChange={(e) => setFilter(e.target.value as UserFilter)}
          aria-label="Filtrar usuarios"
          style={{ flex: "0 0 190px", width: "auto" }}
        >
          <option value="all">Todos</option>
          <option value="admin">Administradores</option>
          <option value="no-team">Sin equipo</option>
        </select>
      </div>

      <table className="table">
        <thead>
          <tr>
            <th {...getThProps("alias")}>Alias{getSortIndicator("alias")}</th>
            <th {...getThProps("name")}>Name{getSortIndicator("name")}</th>
            <th {...getThProps("participationMode")}>
              Modalidad{getSortIndicator("participationMode")}
            </th>
            <th {...getThProps("isAdmin")}>
              Admin{getSortIndicator("isAdmin")}
            </th>
            <th {...getThProps("isTeamLeader")}>
              Team Leader{getSortIndicator("isTeamLeader")}
            </th>
            <th {...getThProps("team")}>Team{getSortIndicator("team")}</th>
            <th {...getThProps("submissions", { textAlign: "right" })}>
              Submissions{getSortIndicator("submissions")}
            </th>
            <th {...getThProps("scores", { textAlign: "right" })}>
              Scores{getSortIndicator("scores")}
            </th>
            <th style={{ textAlign: "right", width: "250px" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedData.map((user) => {
            const isSelf = user.id === currentUserId;
            return (
              <tr key={user.id}>
                <td style={{ fontWeight: 500 }}>{user.alias}</td>
                <td>{user.name}</td>
                <td>
                  <span
                    style={{
                      color:
                        user.participationMode === "IN_PERSON"
                          ? "var(--accent)"
                          : "var(--fg-muted)",
                    }}
                  >
                    {user.participationMode === "IN_PERSON"
                      ? "Presencial"
                      : "Virtual"}
                  </span>
                </td>
                <td>
                  <span
                    style={{
                      color: user.isAdmin ? "var(--success)" : "var(--fg-dim)",
                    }}
                  >
                    {user.isAdmin ? "Yes" : "No"}
                  </span>
                </td>
                <td>
                  <span
                    style={{
                      color: user.isTeamLeader
                        ? "var(--success)"
                        : "var(--fg-dim)",
                    }}
                  >
                    {user.isTeamLeader ? "Yes" : "No"}
                  </span>
                </td>
                <td>
                  {user.team ? (
                    <span style={{ color: "var(--accent)" }}>
                      {user.team.name}
                    </span>
                  ) : (
                    <span style={{ color: "var(--fg-dim)" }}>—</span>
                  )}
                </td>
                <td style={{ textAlign: "right" }}>
                  {user._count.submissions}
                </td>
                <td style={{ textAlign: "right" }}>{user._count.scores}</td>
                <td>
                  <div className="row-actions">
                    <button
                      className="btn btn-sm"
                      onClick={() => setModal(user)}
                    >
                      editar
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => setCredentialsFor(user)}
                      title="Regenerar la contraseña y enviar la credencial por email"
                    >
                      credenciales
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => deleteUser(user.id, user.alias)}
                      disabled={isSelf}
                      title={
                        isSelf
                          ? "No puedes eliminar tu propia cuenta"
                          : undefined
                      }
                    >
                      eliminar
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
          {sortedData.length === 0 && (
            <tr>
              <td
                colSpan={9}
                style={{ textAlign: "center", color: "var(--fg-dim)" }}
              >
                Ningún usuario coincide con la búsqueda.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {modal && (
        <UserModal
          initial={
            modal === "new"
              ? null
              : {
                  alias: modal.alias,
                  name: modal.name,
                  password: "",
                  isAdmin: modal.isAdmin,
                  isTeamLeader: modal.isTeamLeader,
                  participationMode: modal.participationMode,
                  teamId: modal.teamId ?? "",
                }
          }
          teams={teams}
          onClose={() => setModal(null)}
          onSave={saveUser}
        />
      )}

      {importing && (
        <ImportUsersModal
          onClose={() => setImporting(false)}
          onImported={loadUsers}
        />
      )}

      {credentialsFor && (
        <ResendCredentialsModal
          user={credentialsFor}
          onClose={() => setCredentialsFor(null)}
        />
      )}
    </div>
  );
}
