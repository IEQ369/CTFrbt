"use client";

import { useEffect, useRef } from "react";
import { useWindowOpen } from "@/components/Intro";
import {
  BASE_MATERIALS,
  clearGrid,
  createGrid,
  drawPoints,
} from "@/lib/logo/scene";
import { drawSymbols, paintGrid, symbolFont } from "@/lib/logo/symbols";
import { isAway, watchPresence } from "@/lib/presence";
import { TREE_MATERIALS, TREE_READY, christmasTree } from "./tree";

const COLUMNS = 46;
const ROWS = 58;
const CELL = 7; // px
const FRAME_MS = 50;
const MAX_DPR = 1.5;
const MAX_STEP = 0.12; // seconds; a paused tab must not make it jump
const SPEED = 0.45; // radians per second

function start(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const cell = Math.round((window.innerWidth <= 768 ? 5 : CELL) * dpr);
  canvas.width = COLUMNS * cell;
  canvas.height = ROWS * cell;
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;

  const materials = [...BASE_MATERIALS, ...TREE_MATERIALS];
  const sheet = drawSymbols(materials, cell, symbolFont());
  const grid = createGrid(COLUMNS, ROWS, ROWS * 0.82);
  const painted = new Uint8Array(grid.cells.length);
  const tree = christmasTree();
  let time = 0;
  let last = 0;
  let handle = 0;

  const render = () => {
    clearGrid(grid);
    const pose = { turnX: 0.16, turnY: time * SPEED, float: 0.02 };
    drawPoints(grid, tree.data, tree.at(time), pose, 0, materials, false);
    paintGrid(ctx, sheet, grid, painted, cell);
  };

  const frame = (now: number) => {
    handle = requestAnimationFrame(frame);
    if (now - last < FRAME_MS) return;
    time += Math.min((now - last) / 1000, MAX_STEP);
    last = now;
    render();
  };

  const update = () => {
    cancelAnimationFrame(handle);
    if (motion.matches) {
      time = TREE_READY;
      render();
    } else if (!isAway()) {
      last = performance.now();
      handle = requestAnimationFrame(frame);
    }
  };

  const unwatch = watchPresence(update);
  motion.addEventListener("change", update);
  update();
  return () => {
    cancelAnimationFrame(handle);
    unwatch();
    motion.removeEventListener("change", update);
  };
}

/** A tree that turns, made of the same symbols as the logo. */
export default function Tree() {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = useWindowOpen(); // it grows once someone can see it

  useEffect(() => {
    if (shown && ref.current) return start(ref.current);
  }, [shown]);

  return <canvas ref={ref} aria-hidden="true" style={{ animation: "none" }} />;
}
