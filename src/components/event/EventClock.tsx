"use client";

import { useEffect, useState } from "react";
import { clockParts, eventClock, eventDate } from "@/lib/event-clock";
import { useEventState } from "./EventState";
import styles from "./EventClock.module.css";

/** How long until the event starts or ends, for who has not signed in yet. */
export default function EventClock() {
  const { config, paused, clockOffset } = useEventState();
  const [now, setNow] = useState(0);

  useEffect(() => {
    const tick = () => setNow(Date.now() + clockOffset);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [clockOffset]);

  const clock = config && now > 0 ? eventClock(config, now) : null;
  // The space is kept, so nothing jumps when the time arrives.
  if (!config || !clock) return <div className={styles.clock} />;
  const { label, left } = clock;
  return (
    <div className={styles.clock}>
      <p className={styles.label}>{paused ? "Evento en pausa" : label}</p>
      {left !== null && !paused && (
        <div className={styles.parts} role="timer" aria-live="off">
          {clockParts(left).map(([value, unit]) => (
            <span key={unit}>
              <b>{value}</b>
              <small>{unit}</small>
            </span>
          ))}
        </div>
      )}
      <p className={styles.date}>{eventDate(config)}</p>
    </div>
  );
}
