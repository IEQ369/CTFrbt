"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import LoadingSpinner from "../ui/LoadingSpinner";
import AdminModal from "./AdminModal";

/** Row shape of GET /api/admin/plazas. */
interface PlazaRow {
  number: number;
  team: { id: string; name: string } | null;
  assignedAt: string | null;
  flags: number;
  files: number;
}

/** Shape of GET /api/admin/plazas/[number]. */
interface PlazaDetail {
  number: number;
  team: { id: string; name: string } | null;
  challenges: {
    id: string;
    title: string;
    flag: string | null;
    files: { name: string; size: number }[];
  }[];
}

const MISSING = { color: "#e5484d" };

const seatName = (n: number) => `p${String(n).padStart(4, "0")}`;

/**
 * Generator seats ("plazas"), shown as «variantes»: each participant's own
 * version of the challenges. One row each. Flags stay out of the table: they are
 * shown one by one in a seat's detail, to answer a claim.
 */
export default function PlazasView() {
  const [rows, setRows] = useState<PlazaRow[]>([]);
  const [challenges, setChallenges] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<PlazaDetail | null>(null);
  const [shown, setShown] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/plazas", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        challenges: number;
        plazas: PlazaRow[];
      };
      setRows(data.plazas);
      setChallenges(data.challenges);
    } catch {
      toast.error("No se pudieron cargar las variantes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openSeat = async (number: number) => {
    try {
      const res = await fetch(`/api/admin/plazas/${number}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      setShown(new Set());
      setOpen((await res.json()) as PlazaDetail);
    } catch {
      toast.error("No se pudo abrir la variante");
    }
  };

  if (loading) return <LoadingSpinner />;

  const query = search.trim().toLowerCase();
  const visible = query
    ? rows.filter(
        (r) =>
          r.team?.name.toLowerCase().includes(query) ||
          seatName(r.number).includes(query) ||
          String(r.number) === query,
      )
    : rows;
  const taken = rows.filter((r) => r.assignedAt).length;

  return (
    <div>
      <div
        style={{
          marginBottom: "16px",
          display: "flex",
          alignItems: "center",
          gap: "14px",
        }}
      >
        <h2 style={{ fontSize: "16px", fontWeight: 600 }}>
          Variantes ({taken} asignadas, {rows.length - taken} libres)
        </h2>
        <input
          className="form-input"
          placeholder="Buscar alias o variante"
          aria-label="Buscar alias o variante"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: "220px", marginLeft: "auto" }}
        />
      </div>

      <table className="table">
        <thead>
          <tr>
            <th>Variante</th>
            <th>Participante</th>
            <th>Asignada</th>
            <th>Flags</th>
            <th>Archivos</th>
          </tr>
        </thead>
        <tbody>
          {visible.length === 0 && (
            <tr>
              <td colSpan={5} style={{ textAlign: "center", opacity: 0.6 }}>
                {rows.length === 0
                  ? "Todavía no hay variantes: importa un paquete del generador."
                  : "Nada coincide con la búsqueda."}
              </td>
            </tr>
          )}
          {visible.map((r) => (
            <tr
              key={r.number}
              onClick={() => openSeat(r.number)}
              style={{ cursor: "pointer" }}
              title="Ver el detalle de la variante"
            >
              <td>{seatName(r.number)}</td>
              <td style={r.team ? undefined : { opacity: 0.6 }}>
                {r.team?.name ??
                  (r.assignedAt ? "participante borrado" : "libre")}
              </td>
              <td>
                {r.assignedAt ? new Date(r.assignedAt).toLocaleString() : "—"}
              </td>
              <td style={r.flags < challenges ? MISSING : undefined}>
                {r.flags}/{challenges}
              </td>
              <td>{r.files}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {open && (
        <AdminModal
          title={`Variante ${seatName(open.number)} · ${open.team?.name ?? "sin participante"}`}
          onClose={() => setOpen(null)}
        >
          {(close) => (
            <>
              <table className="table">
                <thead>
                  <tr>
                    <th>Reto</th>
                    <th>Flag</th>
                    <th>Archivos</th>
                  </tr>
                </thead>
                <tbody>
                  {open.challenges.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}</td>
                      <td>
                        {c.flag === null ? (
                          <span style={MISSING}>falta</span>
                        ) : shown.has(c.id) ? (
                          <code style={{ userSelect: "all" }}>{c.flag}</code>
                        ) : (
                          <button
                            className="btn btn-sm"
                            onClick={() =>
                              setShown((s) => new Set(s).add(c.id))
                            }
                          >
                            ver
                          </button>
                        )}
                      </td>
                      <td>
                        {c.files.length === 0
                          ? "—"
                          : c.files
                              .map((f) => `${f.name} (${f.size} B)`)
                              .join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: "16px", textAlign: "right" }}>
                <button className="btn" onClick={close}>
                  Cerrar
                </button>
              </div>
            </>
          )}
        </AdminModal>
      )}
    </div>
  );
}
