"use client";

import { serverMessage } from "@/lib/server-messages";
import { useEffect, useId, useState } from "react";
import toast from "react-hot-toast";
import {
  EMPTY_CHALLENGE,
  toPayload,
  toValues,
  validateChallenge,
  type ChallengeTab,
  type ChallengeValues,
  type HintValues,
} from "@/lib/challenge-form";
import AdminModal from "./AdminModal";
import {
  ChallengeFilesPanel,
  DockerfilePanel,
  formatSize,
  TestInstancePanel,
  type Challenge,
  type FileVisibility,
} from "./ChallengePanels";

export interface ChallengeActions {
  uploadingId: string | null;
  testBusyId: string | null;
  rebuildBusyId: string | null;
  ttlBusyId: string | null;
  onReload: () => Promise<void>;
  onUploadFiles: (
    id: string,
    files: File[],
    purpose: FileVisibility,
  ) => Promise<string | null>;
  onDeleteFile: (id: string, fileId: string) => void;
  onStartTest: (id: string) => void;
  onStopTest: (id: string) => void;
  onRebuild: (id: string, dockerfile: string) => Promise<string | null>;
  onSaveTtl: (id: string, ttlMinutes: number | null) => Promise<string | null>;
  onSaveFlagContent: (
    id: string,
    flagContent: string | null,
  ) => Promise<string | null>;
  flagContentBusyId: string | null;
}

interface ChallengeModalProps extends ChallengeActions {
  /** Null while creating, until the challenge has been stored. */
  challenge: Challenge | null;
  categoryOptions: string[];
  onCreated: (id: string) => void;
  onClose: () => void;
}

class SaveError extends Error {
  constructor(
    message: string,
    readonly tab?: ChallengeTab,
  ) {
    super(message);
  }
}

async function send(url: string, method: "POST" | "PUT", body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new SaveError("No se pudo conectar con el servidor.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok)
    throw new SaveError(
      serverMessage(data?.error, "No se pudo guardar el reto."),
    );
  return data.challenge;
}

const TAB_LABELS: Record<ChallengeTab, string> = {
  general: "General",
  flag: "Flag y pistas",
  files: "Archivos",
  container: "Contenedor",
};

/** Creates or edits a challenge, following the Teams window. */
export default function ChallengeModal({
  challenge,
  categoryOptions,
  onCreated,
  onClose,
  onReload,
  uploadingId,
  testBusyId,
  rebuildBusyId,
  ttlBusyId,
  onUploadFiles,
  onDeleteFile,
  onStartTest,
  onStopTest,
  onRebuild,
  onSaveTtl,
  onSaveFlagContent,
}: ChallengeModalProps) {
  const formId = useId();
  const [baseline, setBaseline] = useState<ChallengeValues>(() =>
    challenge ? toValues(challenge) : EMPTY_CHALLENGE,
  );
  const [values, setValues] = useState(baseline);
  const [tab, setTab] = useState<ChallengeTab>("general");
  const [mode, setMode] = useState<"static" | "dynamic">(
    challenge?.containerConfig ? "dynamic" : "static",
  );
  // Set as soon as it is stored, so a retry never creates a second one.
  const [savedId, setSavedId] = useState(challenge?.id ?? null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dockerfile, setDockerfile] = useState("");
  const [panelDirty, setPanelDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flagPrefix, setFlagPrefix] = useState("flag");

  useEffect(() => {
    fetch("/api/game", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setFlagPrefix(data.gameConfig?.flagPrefix ?? "flag"))
      .catch(() => {});
  }, []);

  const config = challenge?.containerConfig ?? null;
  const isDynamic = config !== null || mode === "dynamic";
  // Files picked before the first save: build context for a dynamic
  // challenge, downloads otherwise.
  const pendingPurpose: FileVisibility = isDynamic ? "BUILD" : "ATTACHMENT";
  const multipleFlags = challenge?.multipleFlags ?? false;
  const hasSingleFlag = !isDynamic && !multipleFlags;
  const solved = (challenge?._count.submissions ?? 0) > 0;
  const tabs: ChallengeTab[] = isDynamic
    ? ["general", "flag", "files", "container"]
    : ["general", "flag", "files"];

  const set = (change: Partial<ChallengeValues>) =>
    setValues((current) => ({ ...current, ...change }));
  const setHint = (index: number, change: Partial<HintValues>) =>
    set({
      hints: values.hints.map((hint, i) =>
        i === index ? { ...hint, ...change } : hint,
      ),
    });

  const dirty =
    JSON.stringify(values) !== JSON.stringify(baseline) ||
    pendingFiles.length > 0 ||
    (!config && dockerfile.trim() !== "") ||
    (config !== null && panelDirty);

  // Takes what the server stored, keeping the requested state: it may still be
  // pending while the challenge is being completed.
  const adopt = (stored: Parameters<typeof toValues>[0]) => {
    const next = toValues(stored);
    setBaseline(next);
    setValues({ ...next, isActive: values.isActive });
  };

  const save = async () => {
    // Files and image come after the challenge exists. Until they are in
    // place it stays inactive, so players never see it half made.
    const needsImage = isDynamic && !config;
    const unfinished = pendingFiles.length > 0 || needsImage;
    const hidden = unfinished && (savedId === null || !baseline.isActive);
    const creating = savedId === null;
    const payload = {
      ...toPayload(values, hasSingleFlag, isDynamic),
      ...(creating && isDynamic && { mode: "dynamic" }),
      ...(hidden && { isActive: false }),
    };

    const stored = creating
      ? await send("/api/admin/challenges", "POST", payload)
      : await send(`/api/admin/challenges/${savedId}`, "PUT", payload);
    const id = stored.id as string;
    setSavedId(id);
    adopt(stored);
    if (creating) {
      await onReload();
      onCreated(id);
    }

    for (const file of pendingFiles) {
      const problem = await onUploadFiles(id, [file], pendingPurpose);
      if (problem) throw new SaveError(problem, "files");
      setPendingFiles((files) => files.filter((f) => f !== file));
    }
    if (needsImage) {
      const problem = await onRebuild(id, dockerfile);
      if (problem) throw new SaveError(problem, "container");
    }
    // The content lives with the container, so it is saved once that exists.
    const content = values.flagContent.trim();
    if (isDynamic && content !== baseline.flagContent.trim()) {
      const problem = await onSaveFlagContent(id, content || null);
      if (problem) throw new SaveError(problem, "flag");
      setBaseline((current) => ({ ...current, flagContent: content }));
      setValues((current) => ({ ...current, flagContent: content }));
    }
    if (hidden && values.isActive) {
      await send(`/api/admin/challenges/${id}`, "PUT", { isActive: true });
      setBaseline((current) => ({ ...current, isActive: true }));
    }
    return needsImage;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const problem =
      validateChallenge(values, hasSingleFlag, isDynamic) ??
      (isDynamic && !config && !dockerfile.trim()
        ? { tab: "container" as const, message: "Escribe el Dockerfile." }
        : null);
    if (problem) {
      setTab(problem.tab);
      setError(problem.message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const building = await save();
      await onReload();
      if (building) {
        // Stay open so the build can be followed.
        toast.success("Reto guardado, construyendo la imagen");
        setTab("container");
      } else {
        toast.success("Reto guardado");
        // Unsaved Dockerfile or lifetime: keep the window so it is not lost.
        if (config && panelDirty) {
          setTab("container");
          setError(
            "El reto se guardó. Falta guardar los cambios del contenedor.",
          );
        } else onClose();
      }
    } catch (problem) {
      const known = problem instanceof SaveError ? problem : null;
      await onReload();
      if (known?.tab) setTab(known.tab);
      setError(known?.message ?? "Ocurrió un error. Prueba de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const field = (
    label: string,
    control: (id: string) => React.ReactNode,
    name: string,
  ) => (
    <div className="modal-field">
      <label className="form-label" htmlFor={`${formId}-${name}`}>
        {label}
      </label>
      {control(`${formId}-${name}`)}
    </div>
  );

  return (
    <AdminModal
      title={savedId ? `Editar reto: ${baseline.title}` : "Nuevo reto"}
      busy={saving}
      dirty={dirty}
      onClose={onClose}
    >
      {(close) => (
        <>
          <div className="modal-tabs" role="tablist">
            {tabs.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={tab === name}
                className={`btn btn-sm ${tab === name ? "btn-selected" : ""}`}
                onClick={() => setTab(name)}
              >
                {TAB_LABELS[name]}
              </button>
            ))}
          </div>

          <form id={formId} onSubmit={submit} noValidate>
            <fieldset disabled={saving} className="modal-fieldset">
              <div hidden={tab !== "general"}>
                {!savedId &&
                  field(
                    "Tipo",
                    (id) => (
                      <select
                        id={id}
                        className="form-input"
                        value={mode}
                        onChange={(e) =>
                          setMode(
                            e.target.value === "dynamic" ? "dynamic" : "static",
                          )
                        }
                      >
                        <option value="static">Estático</option>
                        <option value="dynamic">Dinámico (contenedor)</option>
                      </select>
                    ),
                    "mode",
                  )}
                {field(
                  "Título",
                  (id) => (
                    <input
                      id={id}
                      className="form-input"
                      value={values.title}
                      onChange={(e) => set({ title: e.target.value })}
                    />
                  ),
                  "title",
                )}
                {field(
                  "Descripción",
                  (id) => (
                    <textarea
                      id={id}
                      className="form-input"
                      rows={5}
                      style={{ resize: "vertical" }}
                      value={values.description}
                      onChange={(e) => set({ description: e.target.value })}
                    />
                  ),
                  "description",
                )}
                <div className="modal-columns">
                  {field(
                    "Categoría",
                    (id) => (
                      <select
                        id={id}
                        className="form-input"
                        value={values.category}
                        onChange={(e) => set({ category: e.target.value })}
                      >
                        <option value="" disabled>
                          Elige una categoría
                        </option>
                        {categoryOptions.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    ),
                    "category",
                  )}
                  {field(
                    "Dificultad",
                    (id) => (
                      <select
                        id={id}
                        className="form-input"
                        value={values.difficulty}
                        onChange={(e) => set({ difficulty: e.target.value })}
                      >
                        {Array.from(
                          new Set([
                            "easy",
                            "medium",
                            "hard",
                            "insane",
                            baseline.difficulty,
                          ]),
                        ).map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    ),
                    "difficulty",
                  )}
                  {field(
                    "Puntos",
                    (id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        className="form-input"
                        value={Number.isNaN(values.points) ? "" : values.points}
                        onChange={(e) =>
                          set({ points: e.target.valueAsNumber })
                        }
                      />
                    ),
                    "points",
                  )}
                </div>
                {field(
                  "Enlace (opcional)",
                  (id) => (
                    <input
                      id={id}
                      type="url"
                      className="form-input"
                      placeholder="https://"
                      value={values.link}
                      onChange={(e) => set({ link: e.target.value })}
                    />
                  ),
                  "link",
                )}
                {field(
                  "Estado",
                  (id) => (
                    <select
                      id={id}
                      className="form-input"
                      value={values.isActive ? "on" : "off"}
                      onChange={(e) =>
                        set({ isActive: e.target.value === "on" })
                      }
                    >
                      <option value="on">Activo</option>
                      <option value="off">Inactivo</option>
                    </select>
                  ),
                  "active",
                )}
                {solved && values.points !== baseline.points && (
                  <p className="modal-warning">
                    Ya hay quienes lo resolvieron: cambiar los puntos no
                    recalcula los suyos.
                  </p>
                )}
              </div>

              <div hidden={tab !== "flag"}>
                {hasSingleFlag &&
                  field(
                    "Flag",
                    (id) => (
                      <input
                        id={id}
                        className="form-input"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={`${flagPrefix}{...}`}
                        value={values.flag}
                        onChange={(e) => set({ flag: e.target.value })}
                      />
                    ),
                    "flag",
                  )}
                {isDynamic && (
                  <>
                    {field(
                      "Contenido de la flag",
                      (id) => (
                        <input
                          id={id}
                          className="form-input"
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={
                            values.dynamicFlags
                              ? "opcional"
                              : "por ejemplo todo_estaba_en_las_cookies"
                          }
                          value={values.flagContent}
                          onChange={(e) => set({ flagContent: e.target.value })}
                        />
                      ),
                      "flag-content",
                    )}
                    <div className="modal-checks">
                      <label>
                        <input
                          type="checkbox"
                          checked={values.dynamicFlags}
                          onChange={(e) =>
                            set({ dynamicFlags: e.target.checked })
                          }
                        />
                        Flag por equipo
                      </label>
                    </div>
                    <p className="modal-note">
                      Quedará así:{" "}
                      <code>
                        {`${flagPrefix}{${values.flagContent.trim() || (values.dynamicFlags ? "" : "...")}${
                          values.dynamicFlags
                            ? `${values.flagContent.trim() ? "-" : ""}<azar>`
                            : ""
                        }}`}
                      </code>
                      .{" "}
                      {values.dynamicFlags
                        ? "Cada equipo recibe la suya al iniciar la instancia; la de otro no puntúa."
                        : "Todos los equipos comparten la misma."}
                    </p>
                    {savedId &&
                      (values.flagContent !== baseline.flagContent ||
                        values.dynamicFlags !== baseline.dynamicFlags) && (
                        <p className="modal-warning">
                          Las flags ya entregadas no cambian; esto aplica a las
                          nuevas.
                        </p>
                      )}
                  </>
                )}
                {multipleFlags && !isDynamic && (
                  <p className="modal-note">
                    Este reto tiene varias flags y no se editan desde aquí.
                  </p>
                )}
                {solved && hasSingleFlag && values.flag !== baseline.flag && (
                  <p className="modal-warning">
                    Ya hay quienes lo resolvieron: conservarán sus puntos con la
                    flag anterior.
                  </p>
                )}
                <span className="form-label">Pistas</span>
                {values.hints.length === 0 && (
                  <p className="modal-note">Todavía no hay pistas.</p>
                )}
                {values.hints.map((hint, index) => (
                  <div key={hint.id ?? `new-${index}`} className="modal-hint">
                    <input
                      className="form-input"
                      aria-label={`Texto de la pista ${index + 1}`}
                      value={hint.content}
                      onChange={(e) =>
                        setHint(index, { content: e.target.value })
                      }
                    />
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      aria-label={`Costo de la pista ${index + 1}`}
                      value={Number.isNaN(hint.cost) ? "" : hint.cost}
                      disabled={hint.purchased}
                      onChange={(e) =>
                        setHint(index, { cost: e.target.valueAsNumber })
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={hint.purchased}
                      title={
                        hint.purchased
                          ? "Ya fue comprada: solo se puede corregir el texto"
                          : undefined
                      }
                      onClick={() =>
                        set({
                          hints: values.hints.filter((_, i) => i !== index),
                        })
                      }
                    >
                      {hint.purchased ? "comprada" : "quitar"}
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ marginBottom: "14px" }}
                  onClick={() =>
                    set({
                      hints: [
                        ...values.hints,
                        { content: "", cost: 0, purchased: false },
                      ],
                    })
                  }
                >
                  + agregar pista
                </button>
              </div>
            </fieldset>
          </form>

          <div hidden={tab !== "files"}>
            {challenge && isDynamic && (
              <ChallengeFilesPanel
                challenge={challenge}
                purpose="BUILD"
                title="Archivos de la imagen"
                hint="Solo los usa el Dockerfile, con COPY y estos nombres exactos. Los participantes no los ven."
                uploading={uploadingId === challenge.id}
                onUploadFiles={onUploadFiles}
                onDeleteFile={onDeleteFile}
              />
            )}
            {challenge && (
              <ChallengeFilesPanel
                challenge={challenge}
                purpose="ATTACHMENT"
                title="Adjuntos"
                hint="Los participantes los descargan desde el reto."
                uploading={uploadingId === challenge.id}
                onUploadFiles={onUploadFiles}
                onDeleteFile={onDeleteFile}
              />
            )}
            {(!challenge || pendingFiles.length > 0) && (
              <div style={{ marginBottom: "14px" }}>
                <p className="modal-note">
                  {isDynamic
                    ? "Se subirán al guardar el reto, como archivos de la imagen: el participante no los ve. Los adjuntos se agregan después de guardar."
                    : "Se subirán al guardar el reto, como adjuntos para los participantes."}
                </p>
                {pendingFiles.map((file, index) => (
                  <div key={`${file.name}-${index}`} className="modal-file">
                    <span>
                      {file.name} ({formatSize(file.size)})
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={saving}
                      onClick={() =>
                        setPendingFiles((files) =>
                          files.filter((f) => f !== file),
                        )
                      }
                    >
                      quitar
                    </button>
                  </div>
                ))}
                {!challenge && (
                  <label className="btn btn-sm">
                    elegir archivos
                    <input
                      type="file"
                      multiple
                      hidden
                      disabled={saving}
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        setPendingFiles((files) => [...files, ...picked]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          {isDynamic && (
            <div hidden={tab !== "container"}>
              {challenge && config ? (
                <>
                  <DockerfilePanel
                    challenge={challenge}
                    busy={rebuildBusyId === challenge.id}
                    ttlBusy={ttlBusyId === challenge.id}
                    onRebuild={onRebuild}
                    onSaveTtl={onSaveTtl}
                    onDirtyChange={setPanelDirty}
                  />
                  <TestInstancePanel
                    challenge={challenge}
                    busy={testBusyId === challenge.id}
                    onStartTest={onStartTest}
                    onStopTest={onStopTest}
                  />
                </>
              ) : (
                field(
                  "Dockerfile",
                  (id) => (
                    <textarea
                      id={id}
                      className="form-input"
                      rows={10}
                      spellCheck={false}
                      style={{ resize: "vertical", fontSize: "12px" }}
                      placeholder={"FROM alpine:3.20\n..."}
                      value={dockerfile}
                      disabled={saving}
                      onChange={(e) => setDockerfile(e.target.value)}
                    />
                  ),
                  "dockerfile",
                )
              )}
            </div>
          )}

          {error && (
            <p className="modal-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-sm"
              onClick={close}
              disabled={saving}
            >
              {savedId && !dirty ? "cerrar" : "cancelar"}
            </button>
            <button
              type="submit"
              form={formId}
              className="btn btn-sm btn-success"
              disabled={saving}
            >
              {saving ? "guardando..." : savedId ? "guardar" : "crear"}
            </button>
          </div>
        </>
      )}
    </AdminModal>
  );
}
