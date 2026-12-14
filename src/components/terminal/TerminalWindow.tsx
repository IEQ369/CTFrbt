"use client";

import { useEventState } from "../event/EventState";
import EventPauseScreen from "../event/EventPauseScreen";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "next-auth";
import Sidebar from "../Sidebar";
import StatusBar from "../StatusBar";
import CRTSettings from "./CRTSettings";
import GameTimer from "../admin/GameTimer";
import { useIntroPhase, type IntroPhase } from "../Intro";
import { setBackdropCovered } from "@/lib/backdrop";
import { HOST_NAME } from "@/lib/brand";
import { useRunCommand } from "@/lib/terminal/useRunCommand";

const INTRO_CLASS: Record<IntroPhase, string> = {
  waiting: "window-waiting",
  playing: "window-hidden",
  opening: "window-opening",
  done: "",
};

export default function TerminalWindow({
  children,
  session,
}: {
  children: React.ReactNode;
  session: Session | null;
}) {
  const [isMinimized, setIsMinimized] = useState(false);
  const phase = useIntroPhase();
  useEffect(() => setBackdropCovered(!isMinimized), [isMinimized, phase]);
  const pathname = usePathname();
  const router = useRouter();
  const { data: liveSession } = useSession();
  const { paused, ready } = useEventState();
  const blocked =
    !liveSession?.user?.isAdmin &&
    !pathname.startsWith("/auth/") &&
    (paused || !ready);

  const open = !blocked && Boolean(liveSession?.user);
  const run = useRunCommand();

  const goToTerminal = () => {
    if (pathname !== "/dashboard") router.push("/dashboard");
  };

  return (
    <div className="app-shell">
      <div
        className={`terminal-window ${INTRO_CLASS[phase]}`}
        style={
          isMinimized
            ? {
                background: "transparent",
                backdropFilter: "none",
                border: "none",
                boxShadow: "none",
                pointerEvents: "none",
              }
            : {}
        }
      >
        <div
          className="title-bar"
          style={
            isMinimized
              ? {
                  borderRadius: "10px",
                  border: "1px solid var(--border)",
                  pointerEvents: "auto",
                }
              : { pointerEvents: "auto" }
          }
        >
          <div className="window-controls">
            <button
              className="window-btn close"
              title="Close"
              onClick={goToTerminal}
            />
            <button
              className="window-btn minimize"
              title="Minimize"
              onClick={() => setIsMinimized(true)}
            />
            <button
              className="window-btn maximize"
              title="Restore"
              onClick={() => setIsMinimized(false)}
            />
          </div>

          <span className="title-text">
            {`${session?.user?.alias || "guest"}@${HOST_NAME}: ~`}
          </span>

          <div className="title-actions">
            <GameTimer variant="titlebar" session={session} />
            {open && (
              <button
                className="title-action-btn"
                onClick={(e) => {
                  setIsMinimized(false);
                  run("anuncios", e.currentTarget);
                }}
              >
                Anuncios
              </button>
            )}
            <CRTSettings />
          </div>
        </div>

        {!isMinimized && (
          <>
            <div className="window-body">
              {open && <Sidebar session={session} />}
              <div className="main-panel">
                <div className="main-content">
                  {blocked ? <EventPauseScreen /> : children}
                </div>
              </div>
            </div>

            {!blocked && <StatusBar />}
          </>
        )}
      </div>
    </div>
  );
}
