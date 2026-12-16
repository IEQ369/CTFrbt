"use client";
import { serverMessage } from "@/lib/server-messages";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useEventState } from "../event/EventState";

export default function EventPauseControls({
  onReady,
}: {
  /** The first status check finished, well or badly. */
  onReady: () => void;
}) {
  const { config, paused, refresh, ready, clockOffset } = useEventState();
  const [minutes, setMinutes] = useState("60");
  const [saving, setSaving] = useState(false);
  const [suspendInstances, setSuspendInstances] = useState(false);
  const [status, setStatus] = useState<{
    controllerOnline: boolean;
    states: Record<string, number>;
    errors: number;
  } | null>(null);
  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/admin/instance-pause", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (active) setStatus(data);
      } catch {
        if (active) setStatus(null);
      }
    };
    void poll().finally(() => {
      if (active) onReady();
    });
    const timer = window.setInterval(() => void poll(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [onReady]);

  const changePause = async (adjustment?: number) => {
    const duration = Number(minutes);
    if (
      !paused &&
      (!Number.isInteger(duration) || duration < 1 || duration > 1440)
    ) {
      toast.error("Elige una duración entre 1 y 1440 minutos");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/game", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          adjustment !== undefined
            ? { action: "adjust", minutes: adjustment }
            : paused
              ? { action: "resume" }
              : { action: "pause", minutes: duration, suspendInstances },
        ),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo actualizar la pausa"),
        );
        return;
      }
      await refresh();
      toast.success(
        adjustment !== undefined
          ? "Pausa actualizada"
          : paused
            ? "Evento reanudado"
            : "Evento en pausa",
      );
    } catch {
      toast.error("No se pudo actualizar la pausa");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="card"
      aria-labelledby="event-pause-title"
      style={{ marginTop: 16 }}
    >
      <h2 id="event-pause-title" style={{ fontSize: 14, marginBottom: 12 }}>
        Pausa del evento
      </h2>
      <p
        style={{
          fontSize: 12,
          color: paused ? "var(--warning)" : "var(--fg-muted)",
          marginBottom: 12,
        }}
      >
        {paused && config?.pausedUntil
          ? `EN PAUSA — se reanuda a las ${new Date(config.pausedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })} (hora local)`
          : "Oculta el contenido del evento y bloquea las acciones de los participantes durante un descanso."}
      </p>
      {!paused && (
        <label style={{ display: "block", fontSize: 12, marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={suspendInstances}
            disabled={saving}
            onChange={(event) => setSuspendInstances(event.target.checked)}
          />{" "}
          Suspender también las instancias de los participantes (conserva su
          tiempo restante)
        </label>
      )}
      <p
        style={{ fontSize: 11, color: "var(--fg-muted)", marginBottom: 12 }}
        role="status"
      >
        Controlador de instancias:{" "}
        {status
          ? status.controllerOnline
            ? "conectado"
            : "desconectado: puede haber suspensiones o reanudaciones pendientes"
          : "estado no disponible"}
        .
        {status &&
          ` Suspendidas: ${status.states.SUSPENDED ?? 0}, suspendiendo: ${status.states.SUSPENDING ?? 0}, reanudando: ${status.states.RESUMING ?? 0}, errores: ${status.errors}.`}
        {paused &&
          config?.suspendInstances &&
          status &&
          ` Todavía encendidas o iniciando: ${(status.states.RUNNING ?? 0) + (status.states.STARTING ?? 0)}.`}
      </p>
      <div
        style={{
          display: "flex",
          alignItems: "end",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        {!paused && (
          <label style={{ fontSize: 12 }}>
            Duración (minutos)
            <input
              className="form-input"
              type="number"
              min="1"
              max="1440"
              step="1"
              value={minutes}
              disabled={saving}
              onChange={(e) => setMinutes(e.target.value)}
              style={{ display: "block", width: 160, marginTop: 6 }}
            />
          </label>
        )}
        {paused && (
          <>
            <button
              type="button"
              className="btn"
              disabled={
                saving ||
                !config?.pausedUntil ||
                Date.parse(config.pausedUntil) - (Date.now() + clockOffset) <=
                  300_000
              }
              onClick={() => void changePause(-5)}
            >
              −5 minutos
            </button>
            <button
              type="button"
              className="btn"
              disabled={
                saving ||
                (!!config?.endTime &&
                  !!config.pausedUntil &&
                  Date.parse(config.pausedUntil) >= Date.parse(config.endTime))
              }
              onClick={() => void changePause(5)}
            >
              +5 minutos
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !ready || !config}
          onClick={() => void changePause()}
        >
          {saving ? "Guardando…" : paused ? "Reanudar evento" : "Pausar evento"}
        </button>
      </div>
      <p
        style={{
          fontSize: 11,
          color: "var(--fg-muted)",
          marginTop: 12,
          lineHeight: 1.6,
        }}
      >
        Se reanuda automáticamente. La hora de fin no cambia y la pausa no puede
        pasar de ella. Los administradores conservan el acceso. Los archivos
        descargados y los servicios externos no se pueden suspender. El
        controlador opcional congela los contenedores de los participantes por
        lotes; las instancias de prueba siguen disponibles. Revisa los números
        de arriba antes de dar la suspensión por completa.
      </p>
    </section>
  );
}
