"use client";

import { useEffect, useState } from "react";
import BackHome from "@/components/ui/BackHome";
import effects from "@/components/ui/effects.module.css";
import { RulesSheet } from "@/components/views/RulesView";
import styles from "@/components/views/RulesView.module.css";
import { loadRules } from "@/lib/terminal/rules";

export default function Rules() {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadRules().then(setText, () => setFailed(true));
  }, []);

  return (
    <>
      <BackHome />
      {failed && <p>No se pudieron cargar las reglas.</p>}
      {text !== null && (
        <section
          className={`${effects.still} ${styles.rules}`}
          style={{ marginTop: "16px" }}
          aria-label="Reglas"
        >
          <RulesSheet text={text} />
        </section>
      )}
    </>
  );
}
