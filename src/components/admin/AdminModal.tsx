"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  "input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]";

/**
 * Admin window, following the Teams one. Rendered on the body because the
 * terminal window's backdrop-filter would otherwise confine it.
 */
export default function AdminModal({
  title,
  busy = false,
  dirty = false,
  onClose,
  children,
}: {
  title: string;
  /** A request is in flight: the window cannot be closed. */
  busy?: boolean;
  /** There are unsaved changes: ask before closing. */
  dirty?: boolean;
  onClose: () => void;
  children: (close: () => void) => React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => {
    if (busy) return;
    if (dirty && !confirm("Hay cambios sin guardar. ¿Cerrar de todos modos?"))
      return;
    onClose();
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    const panel = panelRef.current;
    const previous = document.activeElement as HTMLElement | null;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = panel.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panel.contains(active)) {
        event.preventDefault();
        first?.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus();
    };
  }, []);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={panelRef}
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 className="modal-title">{title}</h2>
        {children(close)}
      </div>
    </div>,
    document.body,
  );
}
