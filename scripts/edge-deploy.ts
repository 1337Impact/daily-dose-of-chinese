// Deploys edge/worker.js, the API's public address on workers.dev, and sets its PROXY_KEY secret.
//   npm run edge:deploy                         reads backend/.env
//   npm run edge:deploy -- backend/.env.production
// Needs CF_API_TOKEN (Workers Scripts: Edit), CF_ACCOUNT_ID, PROXY_KEY and optionally CF_WORKER (default
// daily-dose-api) in that file or the environment. The API itself keeps TUNNEL_URL up to date (TUNNEL=1).

import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..");
const file = path.resolve(process.argv[2] ?? path.join(ROOT, "backend/.env"));

const env: Record<string, string> = {};
for (const line of readFileSync(file, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
}
const get = (k: string, fallback?: string) => process.env[k] || env[k] || fallback || "";
const token = get("CF_API_TOKEN");
const account = get("CF_ACCOUNT_ID");
const worker = get("CF_WORKER", "daily-dose-api");
const proxyKey = get("PROXY_KEY");
if (!token || !account || !proxyKey) throw new Error(`CF_API_TOKEN, CF_ACCOUNT_ID and PROXY_KEY must be set (${file})`);

const API = `https://api.cloudflare.com/client/v4/accounts/${account}/workers`;
async function cf(url: string, init: RequestInit) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });
  const body = (await r.json()) as { success: boolean; errors?: { message: string }[]; result?: unknown };
  if (!body.success) throw new Error(`${init.method} ${url}: ${body.errors?.map((e) => e.message).join("; ")}`);
  return body.result;
}

const form = new FormData();
form.append("metadata", new Blob([JSON.stringify({ main_module: "worker.js", compatibility_date: "2026-11-01", keep_bindings: ["secret_text"] })], { type: "application/json" }));
form.append("worker.js", new Blob([readFileSync(path.join(ROOT, "edge/worker.js"))], { type: "application/javascript+module" }), "worker.js");
await cf(`${API}/scripts/${worker}`, { method: "PUT", body: form });
await cf(`${API}/scripts/${worker}/subdomain`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true, previews_enabled: false }),
});
await cf(`${API}/scripts/${worker}/secrets`, {
  method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "PROXY_KEY", text: proxyKey, type: "secret_text" }),
});
const sub = (await cf(`${API}/subdomain`, { method: "GET" })) as { subdomain: string };
console.log(`deployed ${worker}: https://${worker}.${sub.subdomain}.workers.dev`);
