"use client";

import { useState } from "react";
import AdminModal from "./AdminModal";

export interface UserFormValues {
  alias: string;
  name: string;
  password: string;
  isAdmin: boolean;
  isTeamLeader: boolean;
  participationMode: string;
  teamId: string;
}

const EMPTY: UserFormValues = {
  alias: "",
  name: "",
  password: "",
  isAdmin: false,
  isTeamLeader: false,
  participationMode: "VIRTUAL",
  teamId: "",
};

/** Creates a user, or edits one when `initial` is given. */
export default function UserModal({
  initial,
  teams,
  onClose,
  onSave,
}: {
  initial: UserFormValues | null;
  teams: { id: string; name: string }[];
  onClose: () => void;
  /** Returns an error to show, or null once saved. */
  onSave: (values: UserFormValues) => Promise<string | null>;
}) {
  const start = initial ?? EMPTY;
  const editing = initial !== null;
  const [values, setValues] = useState(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = (Object.keys(start) as (keyof UserFormValues)[]).some(
    (key) => start[key] !== values[key],
  );
  const set = (change: Partial<UserFormValues>) =>
    setValues((current) => ({ ...current, ...change }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!values.alias.trim() || !values.name.trim()) {
      setError("El alias y el nombre no pueden estar vacíos.");
      return;
    }
    if (/\s/.test(values.password)) {
      setError("La contraseña no puede contener espacios.");
      return;
    }
    setSaving(true);
    setError(null);
    const problem = await onSave(values);
    setSaving(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <AdminModal
      title={editing ? `Editar usuario: ${start.alias}` : "Nuevo usuario"}
      busy={saving}
      dirty={dirty}
      onClose={onClose}
    >
      {(close) => (
        <form onSubmit={submit}>
          {!editing && (
            <div className="modal-field">
              <label className="form-label" htmlFor="user-alias">
                Alias
              </label>
              <input
                id="user-alias"
                className="form-input"
                value={values.alias}
                onChange={(e) => set({ alias: e.target.value })}
                minLength={3}
                maxLength={32}
                required
                disabled={saving}
                autoComplete="off"
              />
            </div>
          )}
          <div className="modal-field">
            <label className="form-label" htmlFor="user-name">
              Nombre
            </label>
            <input
              id="user-name"
              className="form-input"
              value={values.name}
              onChange={(e) => set({ name: e.target.value })}
              maxLength={48}
              required
              disabled={saving}
              autoComplete="off"
            />
          </div>
          <div className="modal-field">
            <label className="form-label" htmlFor="user-mode">
              Modalidad de participación
            </label>
            <select
              id="user-mode"
              className="form-input"
              value={values.participationMode}
              onChange={(e) => set({ participationMode: e.target.value })}
              disabled={saving}
            >
              <option value="IN_PERSON">Presencial</option>
              <option value="VIRTUAL">Virtual</option>
            </select>
          </div>
          <div className="modal-field">
            <label className="form-label" htmlFor="user-password">
              {editing ? "Nueva contraseña" : "Contraseña"}
            </label>
            <input
              id="user-password"
              type="password"
              className="form-input"
              value={values.password}
              onChange={(e) => set({ password: e.target.value })}
              placeholder={editing ? "Vacío para no cambiarla" : undefined}
              minLength={6}
              maxLength={128}
              required={!editing}
              disabled={saving}
              autoComplete="new-password"
            />
          </div>
          <div className="modal-field">
            <label className="form-label" htmlFor="user-team">
              Equipo
            </label>
            <select
              id="user-team"
              className="form-input"
              value={values.teamId}
              onChange={(e) => set({ teamId: e.target.value })}
              disabled={saving}
            >
              <option value="">Sin equipo</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div className="modal-field modal-checks">
            <label>
              <input
                type="checkbox"
                checked={values.isAdmin}
                onChange={(e) => set({ isAdmin: e.target.checked })}
                disabled={saving}
              />
              Administrador
            </label>
            <label>
              <input
                type="checkbox"
                checked={values.isTeamLeader}
                onChange={(e) => set({ isTeamLeader: e.target.checked })}
                disabled={saving}
              />
              Líder de equipo
            </label>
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
              {saving ? "guardando..." : editing ? "guardar" : "crear"}
            </button>
          </div>
        </form>
      )}
    </AdminModal>
  );
}
