"use client";

import { useEffect, useState, useCallback } from "react";
import { fetchCached } from "@/lib/terminal/cache";

export function RulesView() {
  const [rules, setRules] = useState("");
  const [loading, setLoading] = useState(true);

  const loadRules = useCallback(async () => {
    try {
      const data = (await fetchCached("/api/rules")) as { rules?: string };
      setRules(data.rules || "Todavía no hay reglas publicadas.");
    } catch (error) {
      console.error("Failed to load rules:", error);
      setRules("No se pudieron cargar las reglas. Prueba de nuevo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "200px",
          color: "var(--fg-dim)",
          fontSize: "14px",
        }}
      >
        Cargando reglas...
      </div>
    );
  }

  return (
    <div style={{ paddingTop: "8px" }}>
      <h1 style={{ fontSize: "24px", fontWeight: 700, marginBottom: "24px" }}>
        Reglas
      </h1>

      <div
        style={{
          fontSize: "14px",
          lineHeight: 1.8,
          color: "var(--fg-muted)",
          whiteSpace: "pre-wrap",
          maxWidth: "700px",
        }}
      >
        {rules}
      </div>
    </div>
  );
}
