// Prints fresh VAPID keys and a cron secret for .env / Vercel settings.
// Usage: node scripts/generate-secrets.mjs
import { generateVAPIDKeys } from "web-push";
import { randomBytes } from "node:crypto";

const { publicKey, privateKey } = generateVAPIDKeys();
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log(`CRON_SECRET=${randomBytes(32).toString("base64url")}`);
