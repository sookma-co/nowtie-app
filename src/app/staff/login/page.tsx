import type { Metadata } from "next";
import { LoginForm } from "@/features/staff/LoginForm";

export const metadata: Metadata = { title: "Masuk staf" };

export default async function LoginPage({ searchParams }: PageProps<"/staff/login">) {
  const { e } = await searchParams;
  return (
    <main className="screen" style={{ justifyContent: "center", gap: 16 }}>
      <h1 className="display" style={{ margin: 0, fontSize: 30 }}>
        Masuk staf
      </h1>
      <p style={{ margin: 0, color: "#3A403D" }}>Pakai akun yang dibuat pemilik toko.</p>
      {e === "no-store" && (
        <p className="err" role="alert">
          Akun ini belum terhubung ke toko mana pun. Minta pemilik toko menambahkan kamu.
        </p>
      )}
      <LoginForm />
      <p style={{ margin: 0, fontSize: 14, color: "var(--mute)", textAlign: "center" }}>Lupa kata sandi? Minta pemilik toko reset.</p>
    </main>
  );
}
