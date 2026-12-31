/**
 * Uploads the server secrets of this install to the Cloudflare Worker (never to the repo).
 *   pnpm setup:secrets
 * Reads SUPABASE_SECRET_KEY (and optionally VAPID_SUBJECT) from .dev.vars, creates CRON_SECRET and
 * FILES_SIGNING_KEY if they are missing, saves them in .dev.vars for `pnpm dev`, and uploads all of them.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";

const file = ".dev.vars";
let text = existsSync(file) ? readFileSync(file, "utf8") : "";
const get = (name) => new RegExp(`^${name}=(.*)$`, "m").exec(text)?.[1]?.replace(/^'(.*)'$/, "$1").trim();
const set = (name, value) => {
  const line = `${name}=${value}`;
  text = new RegExp(`^${name}=.*$`, "m").test(text) ? text.replace(new RegExp(`^${name}=.*$`, "m"), line) : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
};

const supabaseSecret = get("SUPABASE_SECRET_KEY");
if (!supabaseSecret || supabaseSecret.startsWith("sb_secret_xxx")) {
  console.error("Pon la Secret key de Supabase en .dev.vars (línea SUPABASE_SECRET_KEY=...) y vuelve a correr este comando.");
  process.exit(1);
}
if (!get("CRON_SECRET")) set("CRON_SECRET", randomBytes(32).toString("hex"));
if (!get("FILES_SIGNING_KEY")) set("FILES_SIGNING_KEY", randomBytes(32).toString("hex"));
writeFileSync(file, text);

const secrets = { SUPABASE_SECRET_KEY: supabaseSecret, CRON_SECRET: get("CRON_SECRET"), FILES_SIGNING_KEY: get("FILES_SIGNING_KEY") };
const subject = get("VAPID_SUBJECT");
if (subject) secrets.VAPID_SUBJECT = subject;

const tmp = ".secrets.tmp.json";
writeFileSync(tmp, JSON.stringify(secrets));
try {
  console.log(`Subiendo ${Object.keys(secrets).join(", ")} a Cloudflare…`);
  const res = spawnSync("pnpm", ["wrangler", "secret", "bulk", tmp], { stdio: "inherit" });
  if (res.status !== 0) process.exit(res.status ?? 1);
  console.log("✅ Secretos guardados en el Worker.");
} finally {
  unlinkSync(tmp);
}
