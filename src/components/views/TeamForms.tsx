"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { serverMessage } from "@/lib/server-messages";

/** Create a team or join one with its code. Only in an event with teams. */
export default function TeamForms({ onTeam }: { onTeam: () => void }) {
  const [teamName, setTeamName] = useState("");
  const [teamCode, setTeamCode] = useState("");
  const [sending, setSending] = useState(false);

  const send = async (
    body: { action: "create" | "join"; teamName?: string; teamCode?: string },
    failed: string,
  ) => {
    setSending(true);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(serverMessage(data.error, failed));
        return;
      }
      toast.success(
        body.action === "create"
          ? `Equipo "${data.team.name}" creado. Código: ${data.team.code}`
          : `Te uniste a "${data.team.name}"`,
      );
      onTeam();
    } catch {
      toast.error(failed);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ maxWidth: "520px" }}>
      <p style={{ color: "var(--fg-muted)", marginBottom: "12px" }}>
        No estás en un equipo.
      </p>
      <form
        className="card"
        style={{ marginBottom: "12px" }}
        onSubmit={(e) => {
          e.preventDefault();
          void send(
            { action: "create", teamName },
            "No se pudo crear el equipo",
          );
        }}
      >
        <label className="form-label" htmlFor="team-name">
          Crear equipo
        </label>
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            id="team-name"
            className="form-input"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="Nombre del equipo"
            maxLength={32}
            autoComplete="off"
            required
          />
          <button className="btn btn-primary" disabled={sending}>
            Crear
          </button>
        </div>
      </form>
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault();
          void send(
            { action: "join", teamCode },
            "No se pudo entrar al equipo",
          );
        }}
      >
        <label className="form-label" htmlFor="team-code">
          Unirse a un equipo
        </label>
        <div style={{ display: "flex", gap: "8px" }}>
          <input
            id="team-code"
            className="form-input"
            value={teamCode}
            onChange={(e) => setTeamCode(e.target.value)}
            placeholder="Código de invitación"
            autoComplete="off"
            required
          />
          <button className="btn" disabled={sending}>
            Unirse
          </button>
        </div>
      </form>
    </div>
  );
}
