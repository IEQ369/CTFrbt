import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export default async function Home() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  const config = await prisma.gameConfig.findFirst({
    orderBy: { createdAt: "desc" },
    select: { registrationEnabled: true },
  });
  const registrationOpen = config?.registrationEnabled !== false;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <h1
        style={{
          fontSize: "28px",
          fontWeight: 700,
          marginBottom: "16px",
          letterSpacing: "1px",
        }}
      >
        Bienvenido a CTFrbt
      </h1>

      <p
        style={{
          color: "var(--fg-muted)",
          fontSize: "15px",
          lineHeight: 1.7,
          marginBottom: "32px",
          maxWidth: "600px",
        }}
      >
        Plataforma Capture The Flag con estética de terminal. Inicia sesión para
        resolver retos, enviar flags y subir en la clasificación.
      </p>

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        <Link href="/auth/signin" className="btn btn-primary">
          Entrar
        </Link>
        {registrationOpen ? (
          <Link href="/auth/signup" className="btn">
            Registrarse
          </Link>
        ) : (
          <span style={{ color: "var(--fg-dim)", alignSelf: "center" }}>
            Registro cerrado
          </span>
        )}
        <Link href="/rules" className="btn">
          Reglas
        </Link>
      </div>

      <div
        style={{
          marginTop: "48px",
          padding: "20px",
          border: "1px solid var(--border)",
          width: "100%",
          flexGrow: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <pre
          style={{
            fontSize: "clamp(12px, 2.2vw, 24px)",
            color: "var(--fg-dim)",
            lineHeight: 1.5,
          }}
        >
          {`  ██████╗████████╗███████╗██████╗ ██████╗ ████████╗
 ██╔════╝╚══██╔══╝██╔════╝██╔══██╗██╔══██╗╚══██╔══╝
 ██║        ██║   █████╗  ██████╔╝██████╔╝   ██║   
 ██║        ██║   ██╔══╝  ██╔══██╗██╔══██╗   ██║   
 ╚██████╗   ██║   ██║     ██║  ██║██████╔╝   ██║   
  ╚═════╝   ╚═╝   ╚═╝     ╚═╝  ╚═╝╚═════╝    ╚═╝`}
        </pre>
      </div>
    </div>
  );
}
