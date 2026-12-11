import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/staff";
import { env } from "@/server/env";
import { loadOpenOrders } from "@/features/staff/board-data";
import { Board } from "@/features/staff/Board";
import { signOut } from "@/features/staff/actions";

export const metadata: Metadata = { title: "Pesanan" };

export default async function StaffBoardPage() {
  const staff = await requireStaff();
  const orders = await loadOpenOrders(staff.tenant.id);
  const e = env();
  return (
    <>
      <Board
        tenantId={staff.tenant.id}
        tenantName={staff.tenant.name}
        initial={orders}
        supabaseUrl={e.NEXT_PUBLIC_SUPABASE_URL}
        supabaseKey={e.NEXT_PUBLIC_SUPABASE_ANON_KEY}
      />
      <nav className="no-print" style={{ maxWidth: 720, margin: "0 auto", display: "flex", justifyContent: "space-between", padding: "8px 18px 24px", fontSize: 15 }}>
        <Link href="/staff/poster" style={{ color: "var(--teal)", fontWeight: 600, minHeight: 44, display: "inline-flex", alignItems: "center" }}>
          QR poster untuk konter
        </Link>
        <form action={signOut}>
          <button className="btn-link">Keluar ({staff.email})</button>
        </form>
      </nav>
    </>
  );
}
