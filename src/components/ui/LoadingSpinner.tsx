"use client";

import { useEffect, useState } from "react";
import LoadingSpinner1 from "./LoadingSpinner1";
import LoadingSpinner2 from "./LoadingSpinner2";
import LoadingSpinner3 from "./LoadingSpinner3";
import LoadingSpinner4 from "./LoadingSpinner4";
import styles from "./LoadingSpinner.module.css";

export default function LoadingSpinner() {
  const [spinner, setSpinner] = useState<number | null>(null);

  useEffect(() => {
    const rand = Math.random();
    if (rand < 0.25) setSpinner(0);
    else if (rand < 0.5) setSpinner(1);
    else if (rand < 0.75) setSpinner(2);
    else setSpinner(3);
  }, []);

  // The stage is there from the start, so nothing jumps when one is chosen.
  return (
    <div className={styles.stage} role="status" aria-label="Cargando">
      <div className={styles.box}>
        {spinner === 0 && <LoadingSpinner1 />}
        {spinner === 1 && <LoadingSpinner2 />}
        {spinner === 2 && <LoadingSpinner3 />}
        {spinner === 3 && <LoadingSpinner4 />}
      </div>
    </div>
  );
}
