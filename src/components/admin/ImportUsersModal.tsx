"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import AdminModal from "./AdminModal";
import {
  MAX_CSV_CHARS,
  CsvParseError,
  parseCsvTable,
  type CsvTable,
  type UserImportMapping,
} from "@/lib/csv-import";

/** One imported participant, as returned by the import route. */
interface CredentialRow {
  alias: string;
  name: string;
  tempPassword: string;
  email: string;
  participationMode: string;
}

/** Header patterns that preselect the columns; the organizer can change them. */
const ALIAS_PATTERN = /nickname|alias|usuario/i;
const NAME_PATTERN = /nombre/i;
const NAME_EXCLUDE = /institucion|trabaja/i;
const MODE_PATTERN = /modalidad/i;
const EMAIL_PATTERN = /correo|e-?mail/i;

function guess(headers: string[], pattern: RegExp, exclude?: RegExp): string {
  const header = headers.find(
    (candidate) => pattern.test(candidate) && !exclude?.test(candidate),
  );
  return header ?? "";
}

const quoteCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;

/**
 * Imports participants from a Google-Forms CSV: pick the file, choose which
 * column fills each field, and confirm. The batch is all-or-nothing; on
 * success the temporary passwords are shown once and can be downloaded.
 */
export default function ImportUsersModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  /** Called after a successful import so the caller can reload its list. */
  onImported: () => void;
}) {
  const [csvText, setCsvText] = useState("");
  const [table, setTable] = useState<CsvTable | null>(null);
  const [aliasCol, setAliasCol] = useState("");
  const [nameCol, setNameCol] = useState("");
  const [emailCol, setEmailCol] = useState("");
  const [modeCol, setModeCol] = useState("");
  const [modeSource, setModeSource] = useState<"column" | "auto">("auto");
  const [autoMode, setAutoMode] = useState<"IN_PERSON" | "VIRTUAL">(
    "IN_PERSON",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<
    { row: number; message: string }[]
  >([]);
  const [report, setReport] = useState<CredentialRow[] | null>(null);

  const readFile = async (file: File) => {
    setError(null);
    setRowErrors([]);
    if (file.size > MAX_CSV_CHARS) {
      setError(
        `El archivo excede el tamaño máximo (${MAX_CSV_CHARS} caracteres).`,
      );
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseCsvTable(text);
      setCsvText(text);
      setTable(parsed);
      setAliasCol(guess(parsed.headers, ALIAS_PATTERN));
      setNameCol(guess(parsed.headers, NAME_PATTERN, NAME_EXCLUDE));
      setEmailCol(guess(parsed.headers, EMAIL_PATTERN));
      const mode = guess(parsed.headers, MODE_PATTERN);
      setModeCol(mode);
      setModeSource(mode === "" ? "auto" : "column");
    } catch (err) {
      setCsvText("");
      setTable(null);
      if (err instanceof CsvParseError) setError(err.message);
      else setError("No se pudo leer el archivo. ¿Es un CSV válido?");
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || table === null) return;
    if (aliasCol === "" || nameCol === "") {
      setError("Elegí las columnas de usuario y nombre.");
      return;
    }
    if (modeSource === "column" && modeCol === "") {
      setError("Elegí la columna de modalidad o activá el auto-llenado.");
      return;
    }
    setBusy(true);
    setError(null);
    setRowErrors([]);
    try {
      const mapping: UserImportMapping = {
        alias: aliasCol,
        name: nameCol,
        ...(modeSource === "column"
          ? { mode: modeCol }
          : { modeDefault: autoMode }),
        ...(emailCol !== "" ? { email: emailCol } : {}),
      };
      const res = await fetch("/api/admin/users/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText, mapping }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo importar.");
        if (Array.isArray(data.errors)) setRowErrors(data.errors);
        return;
      }
      setReport(data.created as CredentialRow[]);
      toast.success(`${data.count} participantes importados`);
      onImported();
    } catch {
      setError("No se pudo conectar con el servidor. Prueba de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const downloadReport = () => {
    if (report === null) return;
    const lines = [
      "alias,contraseña,email,modalidad",
      ...report.map((row) =>
        [row.alias, row.tempPassword, row.email, row.participationMode]
          .map(quoteCsv)
          .join(","),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `credenciales-ctf-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const columnSelect = (
    value: string,
    onChange: (value: string) => void,
    label: string,
    emptyLabel: string,
  ) => (
    <select
      className="form-input"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={busy}
      aria-label={label}
    >
      <option value="">{emptyLabel}</option>
      {table?.headers.map((header, index) => (
        <option key={`${index}:${header}`} value={header}>
          {header}
        </option>
      ))}
    </select>
  );

  return (
    <AdminModal
      title="Importar participantes (CSV)"
      busy={busy}
      dirty={table !== null && report === null}
      onClose={onClose}
    >
      {(close) => {
        if (report !== null) {
          return (
            <div>
              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: "13px",
                  color: "var(--fg-muted)",
                }}
              >
                Descargá el reporte ahora: las contraseñas temporales no se
                vuelven a mostrar y no se guardan en la base de datos.
              </p>
              <div style={{ maxHeight: "320px", overflowY: "auto" }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Contraseña temporal</th>
                      <th>Email</th>
                      <th>Modalidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.map((row) => (
                      <tr key={row.alias}>
                        <td>{row.alias}</td>
                        <td
                          style={{
                            fontFamily: "monospace",
                            color: "var(--success)",
                          }}
                        >
                          {row.tempPassword}
                        </td>
                        <td>{row.email || "—"}</td>
                        <td>
                          {row.participationMode === "IN_PERSON"
                            ? "Presencial"
                            : "Virtual"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-sm" onClick={close}>
                  cerrar
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-success"
                  onClick={downloadReport}
                >
                  descargar reporte
                </button>
              </div>
            </div>
          );
        }

        return (
          <form onSubmit={submit}>
            <div className="modal-field">
              <label className="form-label" htmlFor="import-csv">
                Archivo CSV
              </label>
              <input
                id="import-csv"
                type="file"
                accept=".csv,text/csv"
                className="form-input"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readFile(file);
                }}
              />
            </div>

            {table !== null && (
              <>
                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: "13px",
                    color: "var(--fg-muted)",
                  }}
                >
                  {table.rows.length} filas · {table.headers.length} columnas
                </p>
                <div className="modal-field">
                  <label className="form-label">Usuario (alias)</label>
                  {columnSelect(
                    aliasCol,
                    setAliasCol,
                    "Columna de alias",
                    "— elegir columna —",
                  )}
                </div>
                <div className="modal-field">
                  <label className="form-label">Nombre</label>
                  {columnSelect(
                    nameCol,
                    setNameCol,
                    "Columna de nombre",
                    "— elegir columna —",
                  )}
                </div>
                <div className="modal-field">
                  <label className="form-label">Modalidad</label>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        gap: "8px",
                        alignItems: "center",
                      }}
                    >
                      <input
                        type="radio"
                        name="import-mode-source"
                        checked={modeSource === "column"}
                        onChange={() => setModeSource("column")}
                        disabled={busy}
                      />
                      Columna del CSV
                    </label>
                    {modeSource === "column" &&
                      columnSelect(
                        modeCol,
                        setModeCol,
                        "Columna de modalidad",
                        "— elegir columna —",
                      )}
                    <label
                      style={{
                        display: "flex",
                        gap: "8px",
                        alignItems: "center",
                      }}
                    >
                      <input
                        type="radio"
                        name="import-mode-source"
                        checked={modeSource === "auto"}
                        onChange={() => setModeSource("auto")}
                        disabled={busy}
                      />
                      Auto-llenar todo como
                    </label>
                    {modeSource === "auto" && (
                      <select
                        className="form-input"
                        value={autoMode}
                        onChange={(event) =>
                          setAutoMode(
                            event.target.value as "IN_PERSON" | "VIRTUAL",
                          )
                        }
                        disabled={busy}
                        aria-label="Modalidad auto-llenada"
                      >
                        <option value="IN_PERSON">Presencial</option>
                        <option value="VIRTUAL">Virtual</option>
                      </select>
                    )}
                  </div>
                </div>
                <div className="modal-field">
                  <label className="form-label">
                    Email (opcional, transitorio)
                  </label>
                  {columnSelect(
                    emailCol,
                    setEmailCol,
                    "Columna de email",
                    "— no mapear —",
                  )}
                </div>

                {rowErrors.length > 0 && (
                  <div style={{ marginBottom: "12px" }}>
                    <p
                      className="modal-error"
                      role="alert"
                      style={{ marginBottom: "6px" }}
                    >
                      No se importó nada — corregí las filas y reintentá:
                    </p>
                    <ul
                      style={{
                        margin: 0,
                        paddingLeft: "20px",
                        fontSize: "13px",
                        color: "var(--fg-muted)",
                        maxHeight: "160px",
                        overflowY: "auto",
                      }}
                    >
                      {rowErrors.map((item) => (
                        <li key={item.row}>
                          Fila {item.row}: {item.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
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
                disabled={busy}
              >
                cancelar
              </button>
              <button
                type="submit"
                className="btn btn-sm btn-success"
                disabled={busy || table === null}
              >
                {busy ? "importando..." : "importar"}
              </button>
            </div>
          </form>
        );
      }}
    </AdminModal>
  );
}
