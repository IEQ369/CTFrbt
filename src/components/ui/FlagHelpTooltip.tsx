"use client";

import { FiHelpCircle } from "react-icons/fi";

export default function FlagHelpTooltip({
  open,
  onToggle,
  text,
  align = "left",
  ariaLabel = "Mostrar ayuda",
}: {
  open: boolean;
  onToggle: () => void;
  text: React.ReactNode;
  align?: "left" | "right";
  ariaLabel?: string;
}) {
  return (
    <div style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="btn"
        aria-label={ariaLabel}
        onClick={onToggle}
        style={{
          padding: "4px 8px",
          fontSize: "13px",
          display: "inline-flex",
          alignItems: "center",
          width: "auto",
        }}
      >
        <FiHelpCircle />
      </button>
      {open && (
        <div
          role="tooltip"
          style={{
            position: "absolute",
            bottom: "calc(100% + 8px)",
            [align]: 0,
            width: "max-content",
            maxWidth: "min(320px, 80vw)",
            zIndex: 60,
            fontSize: "11px",
            color: "var(--fg-muted)",
            background: "var(--bg, #000)",
            border: "1px solid var(--border)",
            borderRadius: 6,
            padding: "8px 10px",
            lineHeight: 1.5,
            textAlign: "left",
            whiteSpace: "normal",
          }}
        >
          {text}
        </div>
      )}
    </div>
  );
}
