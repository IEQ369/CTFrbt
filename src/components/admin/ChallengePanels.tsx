"use client";

import { useEffect, useState } from "react";
import ExpiryCountdown from "@/components/ExpiryCountdown";
import type { ChallengeSource } from "@/lib/challenge-form";
import type { ChallengeFileInfo, FileVisibility } from "@/lib/uploads";

export type { ChallengeFileInfo, FileVisibility };

export interface ChallengeContainerConfig {
  dockerfile: string;
  flagContent: string | null;
  ttlMinutes: number | null;
  buildState: "QUEUED" | "BUILDING" | "READY" | "FAILED" | string;
  buildId: string | null;
  imageDigest: string | null;
  buildLog: string | null;
  pendingState: string | null;
  pendingDigest: string | null;
  pendingLog: string | null;
  testState: string | null;
  testAccessUrl: string | null;
  testExpiresAt: string | null;
}


export interface Challenge {
  id: string;
  title: string;
  description: string;
  flag: string | null;
  multipleFlags: boolean;
  dynamicFlags?: boolean;
  link: string | null;
  hints?: ChallengeSource["hints"];
  category: string;
  points: number;
  difficulty: string;
  isActive: boolean;
  isLocked: boolean;
  containerConfig?: ChallengeContainerConfig | null;
  files?: ChallengeFileInfo[];
  _count: { submissions: number };
}

/** Files of one visibility that belong to a challenge. */
export function filesFor(
  challenge: Challenge,
  visibility: FileVisibility,
): ChallengeFileInfo[] {
  return (challenge.files ?? []).filter(
    (file) => file.visibility === visibility,
  );
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Files of one visibility of a saved challenge: player downloads
 * (ATTACHMENT) or, for a dynamic challenge, the image build context (BUILD).
 */
export function ChallengeFilesPanel({
  challenge,
  purpose,
  title,
  hint,
  uploading,
  onUploadFiles,
  onDeleteFile,
}: {
  challenge: Challenge;
  purpose: FileVisibility;
  title: string;
  hint: string;
  uploading: boolean;
  onUploadFiles: (
    challengeId: string,
    files: File[],
    purpose: FileVisibility,
  ) => Promise<string | null>;
  onDeleteFile: (challengeId: string, fileId: string) => void;
}) {
  const files = filesFor(challenge, purpose);
  return (
    <div style={{ padding: "10px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "6px",
        }}
      >
        <span style={{ fontSize: "12px", fontWeight: 600 }}>{title}</span>
        <label
          className="btn btn-sm"
          style={{ cursor: uploading ? "default" : "pointer", margin: 0 }}
        >
          {uploading ? "Subiendo..." : "subir archivos"}
          <input
            type="file"
            multiple
            hidden
            disabled={uploading}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              if (picked.length > 0)
                void onUploadFiles(challenge.id, picked, purpose);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div
        style={{
          fontSize: "11px",
          color: "var(--fg-dim)",
          marginBottom: "8px",
        }}
      >
        {hint}
      </div>
      {files.length === 0 ? (
        <span style={{ fontSize: "12px", color: "var(--fg-dim)" }}>
          Todavía no hay archivos.
        </span>
      ) : (
        files.map((file) => (
          <div
            key={file.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "4px",
              fontSize: "12px",
            }}
          >
            <span style={{ fontFamily: "var(--font-mono)" }} title={file.name}>
              {file.storedName}
            </span>
            <span style={{ color: "var(--fg-dim)" }}>
              {formatSize(file.size)}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginLeft: "auto" }}
              onClick={() => onDeleteFile(challenge.id, file.id)}
            >
              quitar
            </button>
          </div>
        ))
      )}
    </div>
  );
}

/**
 * Dockerfile editor for a dynamic challenge: save a modified Dockerfile to
 * kick a rolling rebuild — the active image keeps serving until the new
 * build is READY.
 */
export function DockerfilePanel({
  challenge,
  busy,
  ttlBusy,
  onRebuild,
  onSaveTtl,
  onDirtyChange,
}: {
  challenge: Challenge;
  busy: boolean;
  ttlBusy: boolean;
  onRebuild: (
    challengeId: string,
    dockerfile: string,
  ) => Promise<string | null>;
  onSaveTtl: (
    challengeId: string,
    ttlMinutes: number | null,
  ) => Promise<string | null>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const config = challenge.containerConfig!;
  const [draft, setDraft] = useState(config.dockerfile);
  const [ttlDraft, setTtlDraft] = useState(
    config.ttlMinutes == null ? "" : String(config.ttlMinutes),
  );
  const dirty =
    draft !== config.dockerfile ||
    ttlDraft !== (config.ttlMinutes == null ? "" : String(config.ttlMinutes));
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  const [buildMessage, setBuildMessage] = useState("");
  const [buildError, setBuildError] = useState(false);
  const [ttlMessage, setTtlMessage] = useState("");
  const [ttlError, setTtlError] = useState(false);
  const rebuilding = config.pendingState === "BUILDING";
  const initialBuildRunning =
    config.buildState === "QUEUED" || config.buildState === "BUILDING";
  const failedLog =
    config.pendingState === "FAILED"
      ? config.pendingLog
      : config.buildState === "FAILED"
        ? config.buildLog
        : null;
  return (
    <div style={{ marginBottom: "10px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          marginBottom: "6px",
        }}
      >
        <span style={{ fontSize: "12px", fontWeight: 600 }}>Dockerfile</span>
        <span
          style={{
            fontSize: "11px",
            fontFamily: "var(--font-mono)",
            color: failedLog
              ? "var(--danger)"
              : rebuilding || initialBuildRunning
                ? "var(--fg-muted)"
                : "var(--success)",
          }}
        >
          {rebuilding
            ? "reconstruyendo…"
            : failedLog
              ? "falló la última construcción"
              : initialBuildRunning
                ? "construyendo…"
                : "lista"}
        </span>
        <button
          type="button"
          className="btn"
          style={{
            marginLeft: "auto",
            cursor: busy || rebuilding ? "default" : "pointer",
            minHeight: 42,
            padding: "10px 16px",
            fontSize: 13,
          }}
          disabled={busy || rebuilding || initialBuildRunning}
          onClick={async () => {
            setBuildError(false);
            setBuildMessage("Guardando Dockerfile…");
            try {
              const error = await onRebuild(challenge.id, draft);
              setBuildError(!!error);
              setBuildMessage(
                error ||
                  "Dockerfile guardado. Las instancias nuevas usarán la imagen reconstruida; las encendidas no cambian.",
              );
            } catch {
              setBuildError(true);
              setBuildMessage(
                "No se pudo guardar el Dockerfile. Prueba de nuevo.",
              );
            }
          }}
        >
          {busy
            ? "Guardando…"
            : rebuilding || initialBuildRunning
              ? "Construyendo…"
              : "guardar y reconstruir"}
        </button>
      </div>
      <p
        role="status"
        style={{
          fontSize: 13,
          margin: "8px 0",
          color: buildError || failedLog ? "var(--danger)" : "var(--fg-dim)",
        }}
      >
        {failedLog
          ? "Falló la construcción. Revisa el detalle y prueba de nuevo."
          : rebuilding || initialBuildRunning
            ? "Construyendo la imagen… El estado se actualiza solo."
            : buildMessage}
      </p>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "end",
          gap: 12,
          margin: "16px 0",
        }}
      >
        <label style={{ fontSize: 14 }}>
          Duración de la instancia (minutos)
          <input
            className="form-input"
            type="number"
            min={1}
            max={2147483647}
            step={1}
            placeholder="Por defecto"
            value={ttlDraft}
            disabled={ttlBusy}
            onChange={(e) => {
              setTtlDraft(e.target.value);
              setTtlMessage("");
            }}
            style={{
              display: "block",
              width: 200,
              maxWidth: "100%",
              minHeight: 42,
              fontSize: 16,
              marginTop: 8,
            }}
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={ttlBusy}
          style={{ minHeight: 42, padding: "10px 16px" }}
          onClick={async () => {
            const value = ttlDraft.trim() === "" ? null : Number(ttlDraft);
            if (
              value !== null &&
              (!Number.isInteger(value) || value < 1 || value > 2147483647)
            ) {
              setTtlError(true);
              setTtlMessage(
                "Escribe un número entero de minutos mayor que cero, o déjalo vacío.",
              );
              return;
            }
            setTtlMessage("Guardando…");
            setTtlError(false);
            try {
              const error = await onSaveTtl(challenge.id, value);
              setTtlError(!!error);
              setTtlMessage(
                error ||
                  "Guardado. Se aplica a las instancias nuevas; las encendidas no cambian.",
              );
            } catch {
              setTtlError(true);
              setTtlMessage("No se pudo guardar la duración. Prueba de nuevo.");
            }
          }}
        >
          {ttlBusy ? "Guardando…" : "guardar duración"}
        </button>
        <p
          style={{
            width: "100%",
            margin: 0,
            fontSize: 12,
            color: "var(--fg-dim)",
          }}
        >
          Duración guardada:{" "}
          {config.ttlMinutes == null
            ? "fin del evento + 15 minutos (sin vencimiento si no hay fin)"
            : `${config.ttlMinutes} minutos`}
          . Vacío usa el valor por defecto. Guardar no reinicia las instancias
          encendidas.
        </p>
        <p
          role="status"
          style={{
            width: "100%",
            margin: 0,
            fontSize: 13,
            color: ttlError ? "var(--danger)" : "var(--success)",
          }}
        >
          {ttlMessage}
        </p>
      </div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck={false}
        style={{
          width: "100%",
          boxSizing: "border-box",
          minHeight: "120px",
          fontFamily: "var(--font-mono)",
          fontSize: "12px",
        }}
      />
      {rebuilding && (
        <div
          style={{ fontSize: "11px", color: "var(--fg-dim)", marginTop: "4px" }}
        >
          La imagen actual sigue en uso mientras se construye la nueva.
        </div>
      )}
      {failedLog && (
        <pre
          style={{
            marginTop: "6px",
            maxHeight: "180px",
            overflow: "auto",
            fontSize: "11px",
            background: "var(--bg-muted, transparent)",
            padding: "6px",
          }}
        >
          {failedLog.slice(-4000)}
        </pre>
      )}
    </div>
  );
}

/**
 * Test instance controls for a dynamic challenge (admin-only): start a
 * short-lived instance from the built image, show its access URL, stop it.
 */
export function TestInstancePanel({
  challenge,
  busy,
  onStartTest,
  onStopTest,
}: {
  challenge: Challenge;
  busy: boolean;
  onStartTest: (challengeId: string) => void;
  onStopTest: (challengeId: string) => void;
}) {
  const config = challenge.containerConfig!;
  const running =
    config.testState === "RUNNING" || config.testState === "STARTING";

  return (
    <div
      style={{
        marginTop: "10px",
        paddingTop: "8px",
        borderTop: "1px solid var(--border, #333)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          fontSize: "12px",
        }}
      >
        <span style={{ fontWeight: 600 }}>Instancia de prueba:</span>
        {running ? (
          <>
            <span
              style={{
                color: "var(--success)",
                fontFamily: "var(--font-mono)",
              }}
            >
              {config.testState}
            </span>
            {config.testAccessUrl ? (
              <a
                href={config.testAccessUrl}
                target="_blank"
                rel="noreferrer"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {config.testAccessUrl}
              </a>
            ) : (
              <span style={{ color: "var(--fg-dim)" }}>sin puertos</span>
            )}
            {config.testExpiresAt && (
              <span style={{ color: "var(--fg-dim)" }}>
                <ExpiryCountdown
                  expiresAt={config.testExpiresAt}
                  label="Tiempo restante:"
                />
              </span>
            )}
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginLeft: "auto" }}
              disabled={busy}
              onClick={() => onStopTest(challenge.id)}
            >
              {busy ? "Deteniendo..." : "detener"}
            </button>
          </>
        ) : (
          <>
            {config.testState && (
              <span
                style={{
                  color: "var(--fg-muted)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {config.testState}
              </span>
            )}
            {config.buildState === "READY" ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{ marginLeft: "auto" }}
                disabled={busy}
                onClick={() => onStartTest(challenge.id)}
              >
                {busy ? "Iniciando..." : "iniciar"}
              </button>
            ) : (
              <span style={{ color: "var(--fg-dim)", marginLeft: "auto" }}>
                imagen sin construir
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
