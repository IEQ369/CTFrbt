import { SYMBOLS, type Material } from "./scene";

/** Every symbol in every color, drawn once; frames only copy from here. */
export function drawSymbols(
  materials: Pick<Material, "tones">[],
  cell: number,
  font: string,
): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  sheet.width = cell * SYMBOLS.length;
  sheet.height = cell * materials.length;
  const ctx = sheet.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.font = `700 ${cell * 1.06}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  materials.forEach(({ tones }, row) =>
    tones.forEach((color, i) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(i * cell, row * cell, cell, cell);
      ctx.clip();
      ctx.fillStyle = color;
      if (SYMBOLS[i] === ".") {
        const dot = Math.max(1, cell * 0.24);
        const gap = (cell - dot) / 2;
        ctx.fillRect(i * cell + gap, row * cell + gap, dot, dot);
      } else {
        ctx.fillText(SYMBOLS[i], (i + 0.5) * cell, (row + 0.55) * cell);
      }
      ctx.restore();
    }),
  );
  return sheet;
}
