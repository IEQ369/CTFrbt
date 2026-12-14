"use client";

import { useState } from "react";
import AdminModal from "./AdminModal";

interface CredentialsResult {
  email: string;
  emailStatus: "sent" | "pending";
  emailError?: string;
  tempPassword: string;
}

/**
 * Regenerates one user's temporary password and emails the credentials to the
 * address typed here. The email is never stored; the new password is shown
 * once so it can be handed out manually when the delivery is pending.
 */
export default function ResendCredentialsModal({
  user,
  onClose,
}: {
  user: { id: string; alias: string; name: string };
  onClose: () => void;
}) {
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CredentialsResult | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudieron regenerar las credenciales.");
        return;
      }
      setResult(data as CredentialsResult);
    } catch {
      setError("No se pudo conectar con el servidor. Prueba de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal
      title={`Regenerar credenciales: ${user.alias}`}
      busy={saving}
      dirty={email.trim() !== "" && result === null}
      onClose={onClose}
    >
      {(close) => {
        if (result !== null) {
          return (
            <div>
              {result.emailStatus === "sent" ? (
                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: "13px",
                    color: "var(--success)",
                  }}
                >
                  Credencial enviada a {result.email}. Sus sesiones activas se
                  cerraron: debe ingresar con la nueva contraseña.
                </p>
              ) : (
                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: "13px",
                    color: "var(--warning)",
                  }}
                >
                  Envío pendiente ({result.emailError ?? "fallo de SMTP"}):{" "}
                  {user.alias} no recibió la credencial — repartila manualmente
                  desde la contraseña de abajo. No se vuelve a mostrar.
                </p>
              )}
              <div className="modal-field">
                <label className="form-label">
                  Nueva contraseña (una sola vez)
                </label>
                <div
                  style={{
                    fontFamily: "monospace",
                    fontSize: "16px",
                    color: "var(--success)",
                    wordBreak: "break-all",
                  }}
                >
                  {result.tempPassword}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-sm" onClick={close}>
                  cerrar
                </button>
              </div>
            </div>
          );
        }

        return (
          <form onSubmit={submit}>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: "13px",
                color: "var(--fg-muted)",
              }}
            >
              Se genera una contraseña temporal nueva para{" "}
              <strong>{user.alias}</strong>, se cierran sus sesiones activas y
              se envía la credencial por email. El email no se guarda en la base
              de datos.
            </p>
            <div className="modal-field">
              <label className="form-label" htmlFor="credentials-email">
                Email de destino
              </label>
              <input
                id="credentials-email"
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="participante@umss.edu"
                required
                disabled={saving}
                autoComplete="off"
              />
            </div>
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
                cancelar
              </button>
              <button
                type="submit"
                className="btn btn-sm btn-success"
                disabled={saving}
              >
                {saving ? "regenerando..." : "regenerar y enviar"}
              </button>
            </div>
          </form>
        );
      }}
    </AdminModal>
  );
}
