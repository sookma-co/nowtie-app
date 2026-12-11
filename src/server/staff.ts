import "server-only";
import { redirect } from "next/navigation";
import { userDb } from "@/server/supabase/user";

export type StaffContext = {
  userId: string;
  email: string;
  tenant: { id: string; name: string; counterLabel: string; posterCode: string };
  role: "owner" | "staff";
};

/**
 * Data access gate for every staff page and action. Reads the session from
 * Supabase (verified server-side with getUser, not just the cookie) and the
 * tenant the user belongs to. Redirects to login otherwise.
 */
export async function requireStaff(): Promise<StaffContext> {
  const db = await userDb();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/staff/login");

  const { data: membership } = await db
    .from("tenant_members")
    .select("role, tenants!inner(id, name, counter_label, poster_code, is_active)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle<{
      role: "owner" | "staff";
      tenants: { id: string; name: string; counter_label: string; poster_code: string; is_active: boolean };
    }>();

  if (!membership || !membership.tenants.is_active) redirect("/staff/login?e=no-store");

  return {
    userId: user.id,
    email: user.email ?? "",
    role: membership.role,
    tenant: {
      id: membership.tenants.id,
      name: membership.tenants.name,
      counterLabel: membership.tenants.counter_label,
      posterCode: membership.tenants.poster_code,
    },
  };
}
