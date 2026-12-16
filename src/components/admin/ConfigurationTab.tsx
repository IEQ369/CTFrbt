"use client";

import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "../ui/LoadingSpinner";
import GameConfiguration from "./GameConfiguration";
import RulesView from "./RulesView";
import styles from "./AdminDashboard.module.css";

// A request that never answers must not keep the tab loading forever.
const MAX_WAIT_MS = 8000;

/** One loading animation for the tab, instead of one per block. */
export default function ConfigurationTab() {
  const [configReady, setConfigReady] = useState(false);
  const [pauseReady, setPauseReady] = useState(false);
  const [rulesReady, setRulesReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const onConfigReady = useCallback(() => setConfigReady(true), []);
  const onPauseReady = useCallback(() => setPauseReady(true), []);
  const onRulesReady = useCallback(() => setRulesReady(true), []);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const ready = timedOut || (configReady && pauseReady && rulesReady);

  return (
    <>
      {!ready && <LoadingSpinner />}
      {/* Mounted while hidden: each block loads its own data. */}
      <div hidden={!ready}>
        <GameConfiguration
          onReady={onConfigReady}
          onPauseReady={onPauseReady}
        />
        <div className={`card ${styles.rulesCard}`}>
          <h2 className={styles.rulesTitle}>Reglas</h2>
          <RulesView onReady={onRulesReady} />
        </div>
      </div>
    </>
  );
}
