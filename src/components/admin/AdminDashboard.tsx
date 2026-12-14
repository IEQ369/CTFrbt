"use client";

import { serverMessage } from "@/lib/server-messages";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useCallback } from "react";
import toast from "react-hot-toast";
import styles from "./AdminDashboard.module.css";
import UsersView from "./UsersView";
import TeamsView from "./TeamsView";
import ConfigurationTab from "./ConfigurationTab";
import SubmissionsView from "./SubmissionsView";
import LogsView from "./LogsView";
import LoadingSpinner from "../ui/LoadingSpinner";
import AdminTabs from "./AdminTabs";
import AdminHeader from "./AdminHeader";
import AnnouncementsView, { type Announcement } from "./AnnouncementsView";
import FleetView from "./FleetView";
import PlazasView from "./PlazasView";
import ChallengesManagement from "./ChallengesManagement";
import type { Challenge } from "./ChallengePanels";
import type { FileVisibility } from "@/lib/uploads";

export default function AdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string>("challenges");
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);

  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [testBusyId, setTestBusyId] = useState<string | null>(null);
  const [rebuildBusyId, setRebuildBusyId] = useState<string | null>(null);

  // Announcement
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementContent, setAnnouncementContent] = useState("");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  // While opening the tab: a refresh keeps the list on screen.
  const [announcementsLoading, setAnnouncementsLoading] = useState(true);

  // The categories to choose from: the usual ones plus any already in use,
  // such as one that came with an import.
  const categoryOptions = Array.from(
    new Set([
      "web",
      "crypto",
      "pwn",
      "forensics",
      "reverse",
      "osint",
      "mobile",
      "blockchain",
      "misc",
      ...challenges.map((c) => c.category),
    ]),
  );

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin");
    if (status === "authenticated" && !session?.user?.isAdmin) router.push("/");
  }, [status, session, router]);

  const loadChallenges = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/challenges");
      const data = await res.json();
      setChallenges(data.challenges || []);
    } catch {
      toast.error("No se pudieron cargar los retos");
    } finally {
      setLoading(false);
    }
  }, []);

  const buildingIds = JSON.stringify(
    challenges
      .filter((item) => {
        const c = item.containerConfig;
        return (
          c &&
          (c.pendingState === "BUILDING" ||
            ["QUEUED", "BUILDING"].includes(c.buildState))
        );
      })
      .map((item) => item.id),
  );

  useEffect(() => {
    const ids: string[] = JSON.parse(buildingIds);
    if (!ids.length) return;
    let cancelled = false;
    let inFlight = false;
    let reportedError = false;
    const refreshBuilds = async () => {
      if (inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        for (const id of ids) {
          if (cancelled) return;
          const response = await fetch(
            `/api/admin/challenges/${id}/container`,
            { cache: "no-store", signal: AbortSignal.timeout(10000) },
          );
          if (!response.ok) throw new Error("Could not refresh build status");
          const data = await response.json();
          if (cancelled) return;
          setChallenges((items) =>
            items.map((item) =>
              item.id === id ? { ...item, containerConfig: data.config } : item,
            ),
          );
        }
        reportedError = false;
      } catch {
        if (!cancelled && !reportedError)
          toast.error(
            "No se pudo actualizar el estado de la construcción; reintentando. Revisa el orquestador.",
          );
        reportedError = true;
      } finally {
        inFlight = false;
      }
    };
    void refreshBuilds();
    const timer = window.setInterval(() => void refreshBuilds(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [buildingIds]);

  const toggleChallenge = async (id: string, isActive: boolean) => {
    try {
      const res = await fetch(`/api/admin/challenges/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(serverMessage(data.error, "No se pudo actualizar el reto"));
        return;
      }
      loadChallenges();
      toast.success(`Reto ${!isActive ? "activado" : "desactivado"}`);
    } catch {
      toast.error("No se pudo actualizar el reto");
    }
  };

  const deleteChallenge = async (id: string, title: string) => {
    if (!confirm(`¿Eliminar "${title}"? No se puede deshacer.`)) return;
    try {
      const res = await fetch(`/api/admin/challenges/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(serverMessage(data.error, "No se pudo eliminar el reto"));
        return;
      }
      loadChallenges();
      toast.success("Reto eliminado");
    } catch {
      toast.error("No se pudo eliminar el reto");
    }
  };

  // Returns an error, or null once every file is stored. One request per file:
  // the server truncates bodies over 30 MB.
  const uploadFiles = async (
    challengeId: string,
    files: File[],
    purpose: FileVisibility,
  ): Promise<string | null> => {
    setUploadingId(challengeId);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("purpose", purpose);
        formData.append("file", file);
        const res = await fetch(`/api/admin/challenges/${challengeId}/files`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          const error = `${file.name}: ${serverMessage(data?.error, "no se pudo subir")}`;
          toast.error(error);
          return error;
        }
      }
      toast.success(
        files.length === 1
          ? "Archivo subido"
          : `${files.length} archivos subidos`,
      );
      return null;
    } catch {
      toast.error("No se pudieron subir los archivos");
      return "No se pudieron subir los archivos. Prueba de nuevo.";
    } finally {
      setUploadingId(null);
      await loadChallenges();
    }
  };

  const deleteFile = async (challengeId: string, fileId: string) => {
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/files/${fileId}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo eliminar el archivo"),
        );
        return;
      }
      loadChallenges();
      toast.success("Archivo eliminado");
    } catch {
      toast.error("No se pudo eliminar el archivo");
    }
  };

  const startTest = async (challengeId: string) => {
    setTestBusyId(challengeId);
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/test-instance`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(
            data.error,
            "No se pudo iniciar la instancia de prueba",
          ),
        );
        return;
      }
      loadChallenges();
      toast.success(
        data.config.testAccessUrl
          ? `Instancia de prueba en ${data.config.testAccessUrl}`
          : "Instancia de prueba iniciada",
      );
    } catch {
      toast.error("No se pudo iniciar la instancia de prueba");
    } finally {
      setTestBusyId(null);
    }
  };

  const stopTest = async (challengeId: string) => {
    setTestBusyId(challengeId);
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/test-instance`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(
            data.error,
            "No se pudo detener la instancia de prueba",
          ),
        );
        return;
      }
      loadChallenges();
      toast.success("Instancia de prueba detenida");
    } catch {
      toast.error("No se pudo detener la instancia de prueba");
    } finally {
      setTestBusyId(null);
    }
  };

  const [ttlBusyId, setTtlBusyId] = useState<string | null>(null);

  const saveTtl = async (challengeId: string, ttlMinutes: number | null) => {
    setTtlBusyId(challengeId);
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/container`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ttlMinutes }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo guardar la duración"),
        );
        return serverMessage(data.error, "No se pudo guardar la duración");
      }
      setChallenges((items) =>
        items.map((item) =>
          item.id === challengeId
            ? { ...item, containerConfig: data.config }
            : item,
        ),
      );
      toast.success("Duración guardada");
      return null;
    } catch {
      toast.error("No se pudo guardar la duración");
      return "No se pudo guardar la duración. Prueba de nuevo.";
    } finally {
      setTtlBusyId(null);
    }
  };

  const rebuildDockerfile = async (challengeId: string, dockerfile: string) => {
    setRebuildBusyId(challengeId);
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/container`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dockerfile }),
        },
      );
      const data = await res.json();
      if (data.config)
        setChallenges((items) =>
          items.map((item) =>
            item.id === challengeId
              ? { ...item, containerConfig: data.config }
              : item,
          ),
        );
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo guardar el Dockerfile"),
        );
        return serverMessage(
          data.error || data.config?.pendingLog || data.config?.buildLog,
          "No se pudo guardar el Dockerfile",
        );
      }

      toast.success("Dockerfile guardado, reconstruyendo la imagen");
      for (const warning of data.warnings ?? []) {
        toast(`Dockerfile: ${serverMessage(warning)}`, { icon: "⚠️" });
      }
      return null;
    } catch {
      toast.error("No se pudo guardar el Dockerfile");
      return "No se pudo guardar el Dockerfile. Revisa la conexión y prueba de nuevo.";
    } finally {
      setRebuildBusyId(null);
    }
  };

  const [flagContentBusyId, setFlagContentBusyId] = useState<string | null>(
    null,
  );
  const [dynamicFlagsBusyId, setDynamicFlagsBusyId] = useState<string | null>(
    null,
  );

  const saveFlagContent = async (
    challengeId: string,
    flagContent: string | null,
  ) => {
    setFlagContentBusyId(challengeId);
    try {
      const res = await fetch(
        `/api/admin/challenges/${challengeId}/container`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flagContent }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        const message = serverMessage(
          data.error,
          "No se pudo guardar el contenido de la flag",
        );
        toast.error(message);
        return message;
      }
      setChallenges((items) =>
        items.map((item) =>
          item.id === challengeId
            ? { ...item, containerConfig: data.config }
            : item,
        ),
      );
      toast.success("Contenido de la flag guardado");
      return null;
    } catch {
      toast.error("No se pudo guardar el contenido de la flag");
      return "No se pudo guardar el contenido de la flag. Prueba de nuevo.";
    } finally {
      setFlagContentBusyId(null);
    }
  };

  const toggleDynamicFlags = async (
    challengeId: string,
    dynamicFlags: boolean,
  ) => {
    setDynamicFlagsBusyId(challengeId);
    try {
      const res = await fetch(`/api/admin/challenges/${challengeId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dynamicFlags }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(serverMessage(data.error, "No se pudo actualizar el reto"));
        return;
      }
      setChallenges((items) =>
        items.map((item) =>
          item.id === challengeId
            ? {
                ...item,
                dynamicFlags: data.challenge?.dynamicFlags ?? item.dynamicFlags,
              }
            : item,
        ),
      );
      toast.success(
        dynamicFlags
          ? "Ahora cada equipo tiene su propia flag"
          : "Ahora todos comparten la misma flag",
      );
    } catch {
      toast.error("Error de conexión");
    } finally {
      setDynamicFlagsBusyId(null);
    }
  };

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: announcementTitle,
          content: announcementContent,
        }),
      });
      if (!res.ok) {
        toast.error("No se pudo crear el anuncio");
        return;
      }
      toast.success("Anuncio publicado");
      setAnnouncementTitle("");
      setAnnouncementContent("");
      loadAnnouncements();
    } catch {
      toast.error("Error de conexión");
    }
  };

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/announcements");
      if (!res.ok) {
        toast.error("No se pudieron cargar los anuncios");
        return;
      }
      const data = await res.json();
      setAnnouncements(data.announcements || []);
    } catch {
      toast.error("No se pudieron cargar los anuncios");
    } finally {
      setAnnouncementsLoading(false);
    }
  }, []);

  const deleteAnnouncement = async (id: string, title: string) => {
    if (!confirm(`¿Eliminar el anuncio "${title}"? No se puede deshacer.`))
      return;
    try {
      const res = await fetch(`/api/admin/announcements/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(data.error, "No se pudo eliminar el anuncio"),
        );
        return;
      }
      toast.success("Anuncio eliminado");
      loadAnnouncements();
    } catch {
      toast.error("No se pudo eliminar el anuncio");
    }
  };

  // Read when their tab is opened. Depends on the role and not on the session
  // object, which is renewed on every window focus: reloading then would close
  // an open challenge window.
  const isAdmin = session?.user?.isAdmin === true;
  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab === "challenges") void loadChallenges();
    if (activeTab === "announcements") void loadAnnouncements();
  }, [isAdmin, activeTab, loadChallenges, loadAnnouncements]);

  const openTab = (tab: string) => {
    if (tab === activeTab) return;
    if (tab === "challenges") setLoading(true);
    if (tab === "announcements") setAnnouncementsLoading(true);
    setActiveTab(tab);
  };

  const handleExportSettings = async () => {
    try {
      const res = await fetch("/api/admin/export");
      if (!res.ok) {
        toast.error("No se pudieron exportar los datos");
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ctfrbt-export-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Datos exportados");
    } catch {
      toast.error("No se pudieron exportar los datos");
    }
  };

  const handleExportZip = async () => {
    try {
      const res = await fetch("/api/admin/backup");
      if (!res.ok) {
        toast.error("No se pudo crear el respaldo");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ctfrbt-backup-${new Date().toISOString().split("T")[0]}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Respaldo descargado");
    } catch {
      toast.error("No se pudo crear el respaldo");
    }
  };

  const handleImportSettings = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !confirm(
        "La importación actualiza o crea equipos y retos. Si el archivo trae anuncios, reemplaza los actuales. Si trae la configuración del evento, reemplaza la actual. La actividad existente (envíos, puntos, etc.) se conserva. No se puede deshacer. ¿Continuar?",
      )
    ) {
      e.target.value = "";
      return;
    }

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      const res = await fetch("/api/admin/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(result.error, "No se pudieron importar los datos"),
        );
        return;
      }

      toast.success("Datos importados");
      loadChallenges();
    } catch {
      toast.error("No se pudo importar: formato de archivo no válido");
    } finally {
      e.target.value = "";
    }
  };

  const handleRestoreBackup = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !confirm(
        "Restaurar un respaldo reemplaza toda la base de datos y los archivos subidos por los del respaldo. No se puede deshacer. ¿Continuar?",
      )
    ) {
      e.target.value = "";
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("confirm", "true");

      const res = await fetch("/api/admin/backup", {
        method: "POST",
        body: formData,
      });

      const result = await res.json();
      if (!res.ok) {
        toast.error(
          serverMessage(result.error, "No se pudo restaurar el respaldo"),
        );
        return;
      }

      toast.success("Respaldo restaurado");
      // The whole database and uploaded files were replaced, so reload to
      // drop every tab's cached data.
      window.setTimeout(() => window.location.reload(), 300);
    } catch {
      toast.error("No se pudo restaurar: formato de archivo no válido");
    } finally {
      e.target.value = "";
    }
  };

  if (status === "loading") {
    return <LoadingSpinner />;
  }

  if (!session?.user?.isAdmin) return null;

  return (
    <div className={styles.dashboard}>
      <AdminHeader
        onImportSettings={handleImportSettings}
        onImportZip={handleRestoreBackup}
        onExportSettings={handleExportSettings}
        onExportZip={handleExportZip}
      />

      {/* Tab Navigation */}
      <AdminTabs activeTab={activeTab} onTabChange={openTab} />

      {/* Tab Content */}

      {/* Challenges Tab */}
      {activeTab === "challenges" && loading && <LoadingSpinner />}
      {activeTab === "challenges" && !loading && (
        <ChallengesManagement
          challenges={challenges}
          categoryOptions={categoryOptions}
          uploadingId={uploadingId}
          testBusyId={testBusyId}
          rebuildBusyId={rebuildBusyId}
          ttlBusyId={ttlBusyId}
          onReload={loadChallenges}
          onToggleChallenge={toggleChallenge}
          onDeleteChallenge={deleteChallenge}
          onUploadFiles={uploadFiles}
          onDeleteFile={deleteFile}
          onStartTest={startTest}
          onStopTest={stopTest}
          onRebuild={rebuildDockerfile}
          onSaveTtl={saveTtl}
          onToggleDynamicFlags={toggleDynamicFlags}
          dynamicFlagsBusyId={dynamicFlagsBusyId}
          onSaveFlagContent={saveFlagContent}
          flagContentBusyId={flagContentBusyId}
        />
      )}

      {/* Fleet Tab */}
      {activeTab === "fleet" && <FleetView />}

      {/* Plazas Tab */}
      {activeTab === "plazas" && <PlazasView />}

      {/* Users Tab */}
      {activeTab === "users" && <UsersView currentUserId={session?.user?.id} />}

      {/* Teams Tab */}
      {activeTab === "teams" && <TeamsView />}

      {/* Submissions Tab */}
      {activeTab === "submissions" && <SubmissionsView />}

      {/* Logs Tab */}
      {activeTab === "logs" && <LogsView />}

      {/* Announcements Tab */}
      {activeTab === "announcements" && (
        <AnnouncementsView
          title={announcementTitle}
          content={announcementContent}
          announcements={announcements}
          loading={announcementsLoading}
          onTitleChange={setAnnouncementTitle}
          onContentChange={setAnnouncementContent}
          onSubmit={createAnnouncement}
          onDelete={deleteAnnouncement}
        />
      )}

      {/* Game Configuration Tab */}
      {activeTab === "configuration" && <ConfigurationTab />}
    </div>
  );
}
