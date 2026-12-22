/**
 * One-time setup of phone notifications (Web Push / VAPID) for this install.
 *   pnpm setup:push           → creates the keys: the public one goes to .env.local (built into the app),
 *                               the private one is uploaded as the Worker secret VAPID_PRIVATE_KEY and saved in .dev.vars.
 *   pnpm setup:push --force   → creates new keys (phones must turn notifications on again).
 * Then run `pnpm run deploy` so the app gets the public key.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const force = process.argv.includes("--force");
const envLocal = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const current = /^NEXT_PUBLIC_VAPID_PUBLIC_KEY=(.+)$/m.exec(envLocal)?.[1]?.trim();
if (current && !force) {
  console.log("Ya hay llaves de notificaciones. Usa --force solo si quieres cambiarlas.");
  process.exit(0);
}

const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const privateJwk = JSON.stringify(await crypto.subtle.exportKey("jwk", keys.privateKey));
const publicKey = Buffer.from(new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey))).toString("base64url");

console.log("Subiendo la llave privada a Cloudflare (secreto VAPID_PRIVATE_KEY)…");
const put = spawnSync("pnpm", ["wrangler", "secret", "put", "VAPID_PRIVATE_KEY"], { input: privateJwk, stdio: ["pipe", "inherit", "inherit"] });
if (put.status !== 0) {
  console.error("No se pudo guardar el secreto. ¿Ya hiciste el primer `pnpm run deploy` con la cuenta correcta?");
  process.exit(1);
}

const setLine = (text, name, value) => {
  const line = `${name}=${value}`;
  return new RegExp(`^${name}=.*$`, "m").test(text) ? text.replace(new RegExp(`^${name}=.*$`, "m"), line) : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
};
writeFileSync(".env.local", setLine(envLocal, "NEXT_PUBLIC_VAPID_PUBLIC_KEY", publicKey));
const devVars = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
writeFileSync(".dev.vars", setLine(devVars, "VAPID_PRIVATE_KEY", `'${privateJwk}'`));
console.log("✅ Llave pública guardada en .env.local y la privada en Cloudflare. Ahora: pnpm run deploy");
