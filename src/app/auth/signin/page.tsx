"use client";

import { signIn } from "next-auth/react";
import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import RecaptchaWidget from "@/components/auth/RecaptchaWidget";
import BackHome from "@/components/ui/BackHome";
import { authMessage } from "@/lib/auth-messages";

export default function SignIn() {
  const router = useRouter();
  const [alias, setAlias] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [recaptchaError, setRecaptchaError] = useState(false);

  const resetRecaptcha = useCallback(() => {
    if (typeof window !== "undefined" && window.__recaptchaReset) {
      window.__recaptchaReset();
    }
  }, []);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    if (siteKey && !recaptchaToken) {
      setLoading(false);
      toast.error("Completa la verificación de seguridad");
      setRecaptchaError(true);
      return;
    }

    try {
      const result = await signIn("credentials", {
        alias,
        password,
        ...(recaptchaToken ? { recaptchaToken } : {}),
        redirect: false,
      });

      if (result?.error) {
        toast.error(authMessage(result.error));
        // If captcha was the issue, reset it
        if (result.error?.toLowerCase().includes("captcha")) {
          resetRecaptcha();
        }
      } else {
        toast.success("Sesión iniciada");
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      toast.error("Ocurrió un error. Prueba de nuevo.");
    } finally {
      setLoading(false);
    }
  };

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
        Iniciar sesión
      </h1>
      <p
        style={{
          color: "var(--fg-dim)",
          fontSize: "13px",
          marginBottom: "32px",
        }}
      >
        Ingresa tus datos para acceder a la plataforma.
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: "20px" }}>
          <label
            htmlFor="signin-alias"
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
            id="signin-alias"
            type="text"
            className="form-input"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder="tu_alias"
            required
            autoComplete="username"
            maxLength={32}
          />
        </div>

        <div style={{ marginBottom: "28px" }}>
          <label
            htmlFor="signin-password"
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
            id="signin-password"
            type="password"
            className="form-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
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
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>

      <p
        style={{
          fontSize: "13px",
          color: "var(--fg-dim)",
          textAlign: "center",
        }}
      >
        ¿No tienes cuenta?{" "}
        <Link href="/auth/signup" style={{ color: "var(--fg-muted)" }}>
          Registrarse
        </Link>
      </p>
    </div>
  );
}
