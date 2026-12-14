"use client";

import { useEffect, useRef, useState } from "react";
import { useIntroPhase } from "@/components/Intro";
import { isAway, watchPresence } from "@/lib/presence";
import { buildGarland, type Style } from "./garland-shape";
import { drawSymbols } from "@/lib/logo/symbols";
import { SYMBOLS } from "@/lib/logo/scene";
import styles from "./Garland.module.css";

const TURN_MS = 1400; // a color turns off, then the next one
const MAX_DPR = 1.5;

// One row of the symbol sheet each: cable, socket, and every color on and off.
const CABLE = ["#0e4a24", "#17693a", "#23914e", "#35b868", "#74e39b"];
const SOCKET = ["#1c2b21", "#2b4032", "#3d5846", "#557562", "#7a9b86"];
const BULBS = [
  ["#6b0d18", "#a81626", "#de2438", "#ff4a5b", "#ffc2c8"],
  ["#6b4d08", "#a87a12", "#e0a92a", "#ffcf52", "#fff0c0"],
  ["#0b5a3a", "#0f8f5c", "#18c483", "#4df0b0", "#d0ffee"],
  ["#12357a", "#1d55bd", "#3281ee", "#62a8ff", "#cfe4ff"],
];
const OFF = ["#1b1b1e", "#26262b", "#34343a", "#46464e", "#5f5f69"];
const MATERIALS = [CABLE, SOCKET, OFF, ...BULBS].map((tones) => ({ tones }));

function start(
  strips: HTMLCanvasElement[],
  style: Style,
): (() => void) | undefined {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let turn = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let paint = () => {};

  const resize = () => {
    const box = document
      .querySelector(".terminal-window")
      ?.getBoundingClientRect();
    if (!box) return;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const small = window.innerWidth <= 768;
    const cell = Math.round((small ? 5 : 6) * dpr);
    const size = cell / dpr;
    const shape = buildGarland(style, box, size, small ? 0.62 : 1);
    const family = getComputedStyle(document.body)
      .getPropertyValue("--font-roboto-mono")
      .trim();
    const sheet = drawSymbols(
      MATERIALS,
      cell,
      family ? `${family}, monospace` : "monospace",
    );
    const { innerWidth: W, innerHeight: H } = window;
    const band = Math.ceil(64 / size) * size;
    const middle = Math.floor((H - band * 2) / size) * size;
    const places = [
      [0, 0, W, band],
      [0, band, band, middle],
      [Math.floor((W - band) / size) * size, band, band + size, middle],
      [0, band + middle, W, H - band - middle],
    ];
    const parts = places.map(([x, y, w, h], i) => {
      const canvas = strips[i];
      canvas.width = Math.ceil(w * dpr);
      canvas.height = Math.ceil(h * dpr);
      Object.assign(canvas.style, {
        left: `${x}px`,
        top: `${y}px`,
        width: `${canvas.width / dpr}px`,
        height: `${canvas.height / dpr}px`,
      });
      const inside = (px: number, py: number, margin = 0) =>
        px >= x - margin &&
        px < x + w + margin &&
        py >= y - margin &&
        py < y + h + margin;
      return {
        ctx: canvas.getContext("2d"),
        x,
        y,
        cells: shape.cells.filter((c) => inside(c.x * size, c.y * size)),
        bulbs: shape.bulbs.filter((b) => inside(b.x, b.y, 30)),
      };
    });

    paint = () => {
      for (const { ctx, x, y, cells, bulbs } of parts) {
        if (!ctx) continue;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        for (const bulb of bulbs) {
          if (bulb.color === turn) continue;
          const bx = (bulb.x - x) * dpr;
          const by = (bulb.y - y) * dpr;
          const r = 24 * (small ? 0.7 : 1) * dpr;
          const glow = ctx.createRadialGradient(bx, by, 0, bx, by, r);
          glow.addColorStop(0, `${BULBS[bulb.color][2]}59`);
          glow.addColorStop(1, `${BULBS[bulb.color][2]}00`);
          ctx.fillStyle = glow;
          ctx.fillRect(bx - r, by - r, r * 2, r * 2);
        }
        for (const { x: cx, y: cy, part, level } of cells) {
          const dx = Math.round((cx * size - x) * dpr);
          const dy = Math.round((cy * size - y) * dpr);
          const row = part < 2 ? part : part - 2 === turn ? 2 : part + 1;
          // A dark base in its own color gives the shape a body.
          ctx.fillStyle = `${MATERIALS[row].tones[level > 2 ? 1 : 0]}70`;
          ctx.fillRect(dx, dy, cell, cell);
          ctx.drawImage(
            sheet,
            Math.min(level, SYMBOLS.length - 1) * cell,
            row * cell,
            cell,
            cell,
            dx,
            dy,
            cell,
            cell,
          );
        }
      }
    };
    paint();
  };

  const update = () => {
    clearInterval(timer);
    if (motion.matches) {
      turn = -1; // all on
      paint();
    } else if (!isAway()) {
      timer = setInterval(() => {
        turn = (turn + 1) % BULBS.length;
        paint();
      }, TURN_MS);
    }
  };

  const unwatch = watchPresence(update);
  resize();
  update();
  window.addEventListener("resize", resize);
  motion.addEventListener("change", update);
  return () => {
    clearInterval(timer);
    unwatch();
    window.removeEventListener("resize", resize);
    motion.removeEventListener("change", update);
  };
}

/** A string of lights around the window, made of the symbols of the logo. */
export default function Garland() {
  const ref = useRef<HTMLDivElement>(null);
  const phase = useIntroPhase();
  // PRUEBA: para elegir entre los ejemplos; se quita al decidir.
  const [style, setStyle] = useState<Style | 0>(1);
  useEffect(() => {
    const saved = Number(localStorage.getItem("luces") ?? 1);
    setStyle(saved as Style | 0);
  }, []);

  const shown = phase === "done" && style !== 0;
  useEffect(() => {
    if (!shown || !ref.current) return;
    return start([...ref.current.querySelectorAll("canvas")], style as Style);
  }, [shown, style]);

  return (
    <>
      {shown && (
        <div ref={ref} className={styles.garland} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <canvas key={i} />
          ))}
        </div>
      )}
      <div className={styles.prueba}>
        luces:
        {[1, 2, 3, 0].map((n) => (
          <button
            key={n}
            aria-pressed={style === n}
            onClick={() => {
              localStorage.setItem("luces", String(n));
              setStyle(n as Style | 0);
            }}
          >
            {n || "sin"}
          </button>
        ))}
      </div>
    </>
  );
}
