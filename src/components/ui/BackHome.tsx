import Link from "next/link";

export default function BackHome() {
  return (
    <Link href="/" style={{ color: "var(--fg-muted)", fontSize: "13px" }}>
      ← Volver al inicio
    </Link>
  );
}
