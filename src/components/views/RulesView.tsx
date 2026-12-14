"use client";

import { useLayoutEffect, useRef, useState } from "react";
import effects from "@/components/ui/effects.module.css";
import {
  GROW_MS,
  createEntrance,
  prefersStill,
  type Entrance,
} from "@/lib/terminal/entrance";
import { parseRules } from "@/lib/terminal/rules";
import { useFolded } from "@/lib/terminal/useFolded";
import styles from "./RulesView.module.css";

const COLOR = "#ffb000";

export function RulesView({
  text,
  entrance,
}: {
  text: string;
  entrance: Entrance;
}) {
  const [folded, fold] = useFolded(entrance);
  const [animated] = useState(() => !entrance.played && !prefersStill());
  const rootRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    entrance.played = true;
    const root = rootRef.current;
    if (!animated || !root) return;
    const parts = (name: string) =>
      root.querySelectorAll<HTMLElement>(`[data-part="${name}"]`);
    const show = createEntrance(COLOR);
    show.framed(root, entrance);
    parts("bar").forEach((bar) => show.reveal(bar, GROW_MS + 80));
    parts("number").forEach((number, i) =>
      show.reveal(number, GROW_MS + 200 + i * 60),
    );
    parts("text").forEach((line, i) =>
      show.enter(line, GROW_MS + 320 + i * 60, {
        transform: "translateX(-12px)",
      }),
    );
    return show.cancel;
  }, [animated, entrance]);

  return (
    <div>
      {folded && (
        <button className={styles.folded} onClick={() => fold(false)}>
          <i aria-hidden="true" />
          reglas — abrir
        </button>
      )}
      <section
        ref={rootRef}
        className={`${effects.still} ${styles.rules}`}
        hidden={folded}
        aria-label="Reglas"
      >
        <RulesSheet text={text} onFold={() => fold(true)} />
      </section>
    </div>
  );
}

/** The rules on their own: the front page shows them without a session. */
export function RulesSheet({
  text,
  onFold,
}: {
  text: string;
  onFold?: () => void;
}) {
  const { intro, rules } = parseRules(text);
  return (
    <>
      <div className={styles.bar} data-part="bar">
        <h2>reglas</h2>
        <span>léelas antes de empezar</span>
        {onFold && (
          <button
            className={styles.close}
            onClick={onFold}
            aria-label="Plegar las reglas"
            title="Plegar"
          >
            X
          </button>
        )}
      </div>
      <div className={styles.sheet} data-part="frame">
        {intro && <p className={styles.intro}>{intro}</p>}
        {rules.length === 0 ? (
          <p className={styles.intro}>Todavía no hay reglas publicadas.</p>
        ) : (
          <ol>
            {rules.map((rule, i) => (
              <li key={i}>
                <b data-part="number" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </b>
                <p data-part="text">{rule}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
