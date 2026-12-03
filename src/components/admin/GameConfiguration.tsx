"use client";

import { serverMessage } from "@/lib/server-messages";
import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import FlagHelpTooltip from "../ui/FlagHelpTooltip";
import EventPauseControls from "./EventPauseControls";
import { useEventState } from "../event/EventState";
import TimeInput24 from "../ui/TimeInput24";

interface GameConfig {
  startTime: string;
  endTime: string | null;
  registrationEnabled?: boolean;
  leaderboardFreezeMinutes?: number | null;
  flagPrefix?: string | null;
}

function pad(num: number): string {
  return String(num).padStart(2, "0");
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function parseLocalDateTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr || !timeStr || !TIME_REGEX.test(timeStr)) return null;

  const [year, month, day] = dateStr.split("-").map(Number);
  const [hours, minutes] = timeStr.split(":").map(Number);

  if (!year || !month || !day) return null;
  if (isNaN(hours) || isNaN(minutes)) return null;

  const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day ||
    d.getHours() !== hours ||
    d.getMinutes() !== minutes
  ) {
    return null;
  }

  if (isNaN(d.getTime())) return null;
  return d;
}

function getDefaultStart(): Date {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

export default function GameConfiguration({
  onReady,
  onPauseReady,
}: {
  onReady: () => void;
  onPauseReady: () => void;
}) {
  const { refresh } = useEventState();
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [leaderboardFreezeMinutes, setLeaderboardFreezeMinutes] = useState<
    number | null
  >(null);
  const [flagPrefix, setFlagPrefix] = useState("");
  const [prefixHelp, setPrefixHelp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/game");
      if (!res.ok) {
        toast.error("No se pudo cargar la configuración");
        return;
      }
      const data = await res.json();
      const config: GameConfig | null = data.config ?? null;

      setRegistrationEnabled(
        config ? config.registrationEnabled !== false : true,
      );

      if (config && config.startTime) {
        const start = new Date(config.startTime);
        setStartDate(formatLocalDate(start));
        setStartTime(formatLocalTime(start));

        if (config.endTime) {
          const end = new Date(config.endTime);
          setEndDate(formatLocalDate(end));
          setEndTime(formatLocalTime(end));
        } else {
          setEndDate("");
          setEndTime("");
        }
      } else {
        const start = getDefaultStart();
        setStartDate(formatLocalDate(start));
        setStartTime(formatLocalTime(start));
        setEndDate("");
        setEndTime("");
      }

      if (
        config?.leaderboardFreezeMinutes !== undefined &&
        config?.leaderboardFreezeMinutes !== null
      ) {
        setLeaderboardFreezeMinutes(config.leaderboardFreezeMinutes);
      } else {
        setLeaderboardFreezeMinutes(null);
      }
      setFlagPrefix(config?.flagPrefix ?? "");
    } catch {
      toast.error("No se pudo cargar la configuración");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (!loading) onReady();
  }, [loading, onReady]);

  const clearEnd = () => {
    setEndDate("");
    setEndTime("");
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!startDate || !startTime) {
      toast.error("La fecha y la hora de inicio son obligatorias");
      return;
    }

    const startDateTime = parseLocalDateTime(startDate, startTime);
    if (!startDateTime) {
      toast.error("Inicio no válido: usa HH:mm (00:00–23:59)");
      return;
    }

    let endDateTime: Date | null = null;
    if (endDate || endTime) {
      if (!endDate || !endTime) {
        toast.error("Completa la fecha y la hora de fin, o deja ambas vacías");
        return;
      }
      endDateTime = parseLocalDateTime(endDate, endTime);
      if (!endDateTime) {
        toast.error("Fin no válido: usa HH:mm (00:00–23:59)");
        return;
      }
      if (endDateTime <= startDateTime) {
        toast.error("El fin debe ser posterior al inicio");
        return;
      }
    }

    // Validate freeze minutes against endTime
    if (
      leaderboardFreezeMinutes !== null &&
      leaderboardFreezeMinutes !== undefined &&
      leaderboardFreezeMinutes > 0
    ) {
      if (!endDateTime) {
        toast.error(
          "Para congelar la clasificación hace falta una hora de fin",
        );
        return;
      }
      const totalMinutes =
        (endDateTime.getTime() - startDateTime.getTime()) / (1000 * 60);
      if (leaderboardFreezeMinutes > totalMinutes) {
        toast.error("El congelamiento no puede durar más que la competencia");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: startDateTime.toISOString(),
          endTime: endDateTime ? endDateTime.toISOString() : null,
          registrationEnabled,
          leaderboardFreezeMinutes:
            leaderboardFreezeMinutes === null ||
            leaderboardFreezeMinutes === undefined
              ? undefined
              : leaderboardFreezeMinutes,
          flagPrefix: flagPrefix.trim() === "" ? null : flagPrefix.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo actualizar la configuración"),
        );
        return;
      }

      if (data.config) {
        const start = new Date(data.config.startTime);
        setStartDate(formatLocalDate(start));
        setStartTime(formatLocalTime(start));

        if (data.config.registrationEnabled !== undefined) {
          setRegistrationEnabled(data.config.registrationEnabled);
        }

        if (data.config.endTime) {
          const end = new Date(data.config.endTime);
          setEndDate(formatLocalDate(end));
          setEndTime(formatLocalTime(end));
        } else {
          setEndDate("");
          setEndTime("");
        }

        if (
          data.config.leaderboardFreezeMinutes !== undefined &&
          data.config.leaderboardFreezeMinutes !== null
        ) {
          setLeaderboardFreezeMinutes(data.config.leaderboardFreezeMinutes);
        } else {
          setLeaderboardFreezeMinutes(null);
        }

        setFlagPrefix(data.config.flagPrefix ?? "");
      }

      await refresh();
      toast.success("Configuración guardada");
    } catch {
      toast.error("Error de conexión");
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    width: "100%",
    minWidth: 0,
    fontSize: "13px",
    height: "38px",
    padding: "6px 10px",
  };

  const headerSpan: React.CSSProperties = {
    fontSize: "11px",
    color: "var(--fg-dim)",
    fontFamily: "var(--font-mono)",
    display: "block",
  };

  const fieldRow: React.CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    alignItems: "center",
  };

  const dateWrapper: React.CSSProperties = {
    flex: "0 1 280px",
  };

  const timeWrapper: React.CSSProperties = {
    flex: "0 0 150px",
  };

  return (
    <>
      <div className="card">
        <h2
          style={{
            fontSize: "14px",
            fontWeight: 600,
            marginBottom: "12px",
          }}
        >
          Configuración del evento
        </h2>

        {loading ? (
          <div
            style={{
              fontSize: "12px",
              color: "var(--fg-dim)",
              fontFamily: "var(--font-mono)",
              minHeight: "120px",
              display: "flex",
              alignItems: "center",
            }}
          >
            Cargando configuración...
          </div>
        ) : (
          <form
            onSubmit={saveConfig}
            style={{
              width: "100%",
              maxWidth: "560px",
              display: "flex",
              flexDirection: "column",
              gap: "20px",
            }}
          >
            <section
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <span style={headerSpan}>INICIO</span>
              <div style={fieldRow}>
                <div style={dateWrapper}>
                  <input
                    type="date"
                    className="form-input"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    disabled={saving}
                    required
                    aria-label="Fecha de inicio"
                    style={inputStyle}
                  />
                </div>
                <div style={timeWrapper}>
                  <TimeInput24
                    value={startTime}
                    onChange={setStartTime}
                    disabled={saving}
                    required
                    ariaLabel="Hora de inicio en formato de 24 horas"
                  />
                </div>
              </div>
            </section>

            <section
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <span style={headerSpan}>FIN (OPCIONAL)</span>
              <div style={fieldRow}>
                <div style={dateWrapper}>
                  <input
                    type="date"
                    className="form-input"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    disabled={saving}
                    aria-label="Fecha de fin"
                    style={inputStyle}
                  />
                </div>
                <div style={timeWrapper}>
                  <TimeInput24
                    value={endTime}
                    onChange={setEndTime}
                    disabled={saving}
                    ariaLabel="Hora de fin en formato de 24 horas"
                  />
                </div>
                <button
                  type="button"
                  onClick={clearEnd}
                  disabled={saving}
                  className="btn btn-sm"
                  style={{ height: "38px" }}
                  aria-label="Quitar la hora de fin"
                >
                  quitar fin
                </button>
              </div>
            </section>

            <section
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <span style={headerSpan}>CONGELAR CLASIFICACIÓN (OPCIONAL)</span>
              <div style={fieldRow}>
                <div style={dateWrapper}>
                  <input
                    type="number"
                    className="form-input"
                    value={
                      leaderboardFreezeMinutes === null ||
                      leaderboardFreezeMinutes === undefined
                        ? ""
                        : leaderboardFreezeMinutes
                    }
                    onChange={(e) =>
                      setLeaderboardFreezeMinutes(
                        e.target.value === "" ? null : Number(e.target.value),
                      )
                    }
                    disabled={saving}
                    min={0}
                    aria-label="Minutos de congelamiento antes del fin"
                    style={inputStyle}
                    placeholder="0"
                  />
                </div>
                <div style={timeWrapper}>
                  <span
                    style={{
                      color: "var(--fg-dim)",
                      fontSize: "12px",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    minutos antes del fin
                  </span>
                </div>
              </div>
              <p
                style={{
                  fontSize: "11px",
                  color: "var(--fg-dim)",
                  lineHeight: 1.5,
                  margin: 0,
                }}
              >
                Minutos antes del fin en que los participantes dejan de ver
                cambios en la clasificación. Los administradores la ven siempre
                en tiempo real. Escribe 0 para desactivarlo.
              </p>
            </section>

            <section
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <span style={headerSpan}>FLAG PREFIX (OPTIONAL)</span>
              <div style={fieldRow}>
                <div style={dateWrapper}>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 6 }}
                  >
                    <input
                      type="text"
                      className="form-input"
                      value={flagPrefix}
                      onChange={(e) =>
                        setFlagPrefix(e.target.value.replace(/[^a-z]/g, ""))
                      }
                      disabled={saving}
                      aria-label="Flag prefix"
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="scesinoel"
                    />
                    <FlagHelpTooltip
                      open={prefixHelp}
                      onToggle={() => setPrefixHelp((v) => !v)}
                      ariaLabel="Cómo se ve la flag"
                      text={
                        <>
                          Las flags quedarán así:{" "}
                          <span style={{ fontFamily: "var(--font-mono)" }}>
                            {`${flagPrefix || "flag"}{contenido-azar}`}
                          </span>
                          . En los retos con flag por equipo se crea la primera
                          vez que cada equipo inicia su instancia y llega al
                          contenedor en la variable FLAG. Las flags ya
                          entregadas no cambian.
                        </>
                      }
                    />
                  </div>
                </div>
              </div>
              <p
                style={{
                  fontSize: "11px",
                  color: "var(--fg-dim)",
                  lineHeight: 1.5,
                  margin: 0,
                }}
              >
                Las flags de retos dinámicos se generan como prefijo{`{...}`}.
                Solo letras minúsculas (a-z). Si lo dejas vacío, se usa flag.
              </p>
            </section>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
              style={{
                alignSelf: "flex-start",
                fontSize: "13px",
              }}
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </form>
        )}

        <div
          style={{
            marginTop: "20px",
            padding: "12px",
            border: "1px solid var(--border)",
            background: "rgba(255, 255, 255, 0.02)",
          }}
        >
          <p
            style={{
              fontSize: "12px",
              color: "var(--fg-muted)",
              lineHeight: 1.8,
            }}
          >
            • Antes del inicio: Los retos están ocultos y los envíos, bloqueados
            <br />
            • Durante el juego: Los retos son visibles y se permiten envíos
            <br />
            • Después del fin: Los retos siguen visibles, pero los envíos están
            bloqueados
            <br />• Sin hora de fin: La competencia continúa indefinidamente
          </p>
        </div>
      </div>
      <EventPauseControls onReady={onPauseReady} />
    </>
  );
}
