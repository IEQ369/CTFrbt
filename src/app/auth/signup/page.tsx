"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import RecaptchaWidget from "@/components/auth/RecaptchaWidget";
import BackHome from "@/components/ui/BackHome";
import { authMessage } from "@/lib/auth-messages";

export default function SignUp() {
  const router = useRouter();
  const [alias, setAlias] = useState("");
  const [name, setName] = useState("");
  const [participationMode, setParticipationMode] = useState<
    "IN_PERSON" | "VIRTUAL" | ""
  >("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [recaptchaError, setRecaptchaError] = useState(false);

  const handleRecaptchaVerify = useCallback((token: string) => {
    setRecaptchaToken(token);
    setRecaptchaError(false);
  }, []);

  const handleRecaptchaExpire = useCallback(() => {
    setRecaptchaToken(null);
  }, []);

  const handleRecaptchaError = useCallback(() => {
    setRecaptchaError(true);
  }, []);

  const resetRecaptcha = useCallback(() => {
    if (typeof window !== "undefined" && window.__recaptchaReset) {
      window.__recaptchaReset();
    }
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      if (password !== confirmPassword) {
        toast.error("Las contraseñas no coinciden");
        return;
      }

      if (password.length < 6) {
        toast.error("La contraseña debe tener al menos 6 caracteres");
        return;
      }

      if (!participationMode) {
        toast.error("Elige una modalidad de participación");
        return;
      }

      const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
      if (siteKey && !recaptchaToken) {
        toast.error("Completa la verificación de seguridad");
        setRecaptchaError(true);
        return;
      }

      setLoading(true);

      try {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            alias,
            name,
            password,
            participationMode,
            recaptchaToken,
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          toast.error(
            authMessage(data.error || "No se pudo completar el registro"),
          );
          // If captcha was the issue or registration failed, reset captcha
          if (data.error?.toLowerCase().includes("captcha")) {
            resetRecaptcha();
          }
          return;
        }

        toast.success("Cuenta creada. Ya puedes iniciar sesión.");
        router.push("/auth/signin");
      } catch {
        toast.error("Ocurrió un error. Prueba de nuevo.");
      } finally {
        setLoading(false);
      }
    },
    [
      alias,
      name,
      participationMode,
      password,
      confirmPassword,
      recaptchaToken,
      resetRecaptcha,
      router,
    ],
  );

  return (
    <div style={{ maxWidth: "400px", margin: "0 auto", paddingTop: "48px" }}>
      <BackHome />
      <h1
        style={{
          fontSize: "24px",
          fontWeight: 700,
          marginBottom: "8px",
          letterSpacing: "0.5px",
        }}
      >
        Registrarse
      </h1>
      <p
        style={{
          color: "var(--fg-dim)",
          fontSize: "13px",
          marginBottom: "32px",
        }}
      >
        Crea una cuenta para participar en los retos.
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: "20px" }}>
          <label
            htmlFor="signup-alias"
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "6px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Alias
          </label>
          <input
            id="signup-alias"
            type="text"
            className="form-input"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder="h4ck3r"
            required
            autoComplete="username"
            maxLength={32}
          />
          <span
            style={{
              fontSize: "11px",
              color: "var(--fg-dim)",
              marginTop: "4px",
              display: "block",
            }}
          >
            Identificador único, de 3 a 32 caracteres.
          </span>
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label
            htmlFor="signup-name"
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "6px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Nombre visible
          </label>
          <input
            id="signup-name"
            type="text"
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre"
            required
            maxLength={48}
          />
        </div>

        <div style={{ marginBottom: "20px" }}>
          <span
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "6px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Modalidad de participación
          </span>
          <div style={{ display: "flex", gap: "16px" }}>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13px",
                color: "var(--fg)",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="signup-mode"
                value="IN_PERSON"
                checked={participationMode === "IN_PERSON"}
                onChange={() => setParticipationMode("IN_PERSON")}
                required
              />
              Presencial
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13px",
                color: "var(--fg)",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name="signup-mode"
                value="VIRTUAL"
                checked={participationMode === "VIRTUAL"}
                onChange={() => setParticipationMode("VIRTUAL")}
                required
              />
              Virtual
            </label>
          </div>
          <span
            style={{
              fontSize: "11px",
              color: "var(--fg-dim)",
              marginTop: "4px",
              display: "block",
            }}
          >
            ¿Juegas en el lugar del evento o en línea?
          </span>
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label
            htmlFor="signup-password"
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "6px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Contraseña
          </label>
          <input
            id="signup-password"
            type="password"
            className="form-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="new-password"
            minLength={6}
          />
        </div>

        <div style={{ marginBottom: "28px" }}>
          <label
            htmlFor="signup-confirm"
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "6px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Confirmar contraseña
          </label>
          <input
            id="signup-confirm"
            type="password"
            className="form-input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="new-password"
          />
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label
            style={{
              display: "block",
              fontSize: "12px",
              color: "var(--fg-muted)",
              marginBottom: "8px",
              textTransform: "uppercase",
              letterSpacing: "1px",
            }}
          >
            Verificación de seguridad
          </label>
          <RecaptchaWidget
            onVerify={handleRecaptchaVerify}
            onExpire={handleRecaptchaExpire}
            onError={handleRecaptchaError}
          />
          {recaptchaError && (
            <p
              style={{
                color: "var(--danger)",
                fontSize: "11px",
                fontFamily: "var(--font-mono)",
                marginTop: "8px",
              }}
            >
              Falló la verificación. Prueba de nuevo.
            </p>
          )}
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading}
          style={{ width: "100%", marginBottom: "16px" }}
        >
          {loading ? "Creando cuenta..." : "Crear cuenta"}
        </button>
      </form>

      <p
        style={{
          fontSize: "13px",
          color: "var(--fg-dim)",
          textAlign: "center",
        }}
      >
        ¿Ya tienes cuenta?{" "}
        <Link href="/auth/signin" style={{ color: "var(--fg-muted)" }}>
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
