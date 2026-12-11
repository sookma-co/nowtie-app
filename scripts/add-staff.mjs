// Adds a staff login to an existing store.
// Usage: node --env-file=.env.local scripts/add-staff.mjs --slug kopi-senja --email kasir@example.com [--role owner]
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

/** Returns the new password, or null if the account already existed. */
export async function addStaff(db, tenantId, email, role = "staff") {
  const password = randomBytes(9).toString("base64url");
  let userId;
  let created = true;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) {
    // Already registered: look the user up instead.
    const { data: list, error: lErr } = await db.auth.admin.listUsers({ perPage: 1000 });
    if (lErr) throw lErr;
    const found = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!found) throw error;
    userId = found.id;
    created = false;
  } else {
    userId = data.user.id;
  }
  const { error: mErr } = await db.from("tenant_members").upsert({ tenant_id: tenantId, user_id: userId, role });
  if (mErr) throw mErr;
  return created ? password : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { slug: { type: "string" }, email: { type: "string" }, role: { type: "string", default: "staff" } },
  });
  if (!values.slug || !values.email || !["owner", "staff"].includes(values.role)) {
    console.error("Need --slug and --email (optional --role owner|staff)");
    process.exit(1);
  }
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const { data: tenant, error } = await db.from("tenants").select("id, name").eq("slug", values.slug).single();
  if (error) throw error;
  const password = await addStaff(db, tenant.id, values.email, values.role);
  console.log(`${values.email} added to ${tenant.name} as ${values.role}${password ? `. One-time password: ${password}` : " (existing account)"}`);
}
