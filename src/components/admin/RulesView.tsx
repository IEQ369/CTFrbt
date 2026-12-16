"use client";

import { serverMessage } from "@/lib/server-messages";
import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";

export default function RulesView({ onReady }: { onReady: () => void }) {
  const [rules, setRules] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadRules = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/rules");
      if (!res.ok) {
        toast.error("No se pudieron cargar las reglas");
        return;
      }
      const data = await res.json();
      setRules(data.rules || "");
    } catch {
      toast.error("No se pudieron cargar las reglas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  useEffect(() => {
    if (!loading) onReady();
  }, [loading, onReady]);

  const saveRules = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast.error(
          serverMessage(data.error, "No se pudieron guardar las reglas"),
        );
        return;
      }

      toast.success("Reglas guardadas");
    } catch {
      toast.error("No se pudieron guardar las reglas");
    } finally {
      setSaving(false);
    }
  };

  // The tab shows the loading animation for all of its blocks.
  if (loading) return null;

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
          Reglas de la competencia
        </h2>
        <button
          onClick={saveRules}
          className="btn btn-primary"
          disabled={saving}
          style={{ fontSize: "12px", padding: "6px 12px" }}
        >
          {saving ? "Guardando..." : "Guardar reglas"}
        </button>
      </div>

      <div className="card">
        <textarea
          value={rules}
          onChange={(e) => setRules(e.target.value)}
          placeholder="Escribe aquí las reglas de la competencia..."
          rows={12}
          style={{
            width: "100%",
            fontSize: "13px",
            fontFamily: "var(--font-mono)",
            background: "transparent",
            color: "var(--fg)",
            border: "1px solid var(--border)",
            borderRadius: "0",
            padding: "12px",
            resize: "vertical",
            outline: "none",
          }}
        />
      </div>
    </div>
  );
}
