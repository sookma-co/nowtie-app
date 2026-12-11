// Creates a store (tenant) and its owner login.
// Usage:
//   node --env-file=.env.local scripts/create-tenant.mjs \
//     --name "Kopi Senja" --slug kopi-senja --counter "Konter 3" --owner owner@example.com
// Prints a one-time password for the owner. Share it privately; they can change it later.
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    name: { type: "string" },
    slug: { type: "string" },
    counter: { type: "string", default: "" },
    owner: { type: "string" },
  },
});
if (!values.name || !values.slug || !values.owner) {
  console.error('Need --name, --slug and --owner. Example: --name "Kopi Senja" --slug kopi-senja --owner a@b.id');
  process.exit(1);
}

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: tenant, error: tErr } = await db
  .from("tenants")
  .insert({ name: values.name, slug: values.slug, counter_label: values.counter })
  .select("id, poster_code")
  .single();
if (tErr) throw tErr;

const { addStaff } = await import("./add-staff.mjs");
const password = await addStaff(db, tenant.id, values.owner, "owner");

console.log(`Store created: ${values.name}`);
console.log(`Poster link: ${process.env.APP_URL}/s/${tenant.poster_code}`);
console.log(`Owner login: ${values.owner}${password ? ` / one-time password: ${password}` : " (existing account)"}`);
