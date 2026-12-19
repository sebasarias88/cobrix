import "server-only";
import { AwsClient } from "aws4fetch";

const ACCOUNT = process.env.R2_ACCOUNT_ID ?? "";
const BUCKET = process.env.R2_BUCKET ?? "";

let client: AwsClient | null = null;
function r2() {
  if (!client) {
    if (!ACCOUNT || !BUCKET || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
      throw new Error("Falta configurar R2 (cuenta, bucket o llaves)");
    }
    client = new AwsClient({
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
    });
  }
  return client;
}

/** Only keys this app creates are accepted: clients/2026-12/<uuid>.webp or collaterals/... */
export const FILE_KEY = /^(clients|collaterals)\/\d{4}-\d{2}\/[0-9a-f-]{36}\.webp$/;

/** One-time link (valid a few minutes) for the browser to read or upload a private file. */
export async function presign(key: string, method: "GET" | "PUT", seconds: number, contentType?: string) {
  const url = new URL(`https://${ACCOUNT}.r2.cloudflarestorage.com/${BUCKET}/${key}`);
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await r2().sign(new Request(url, { method, headers: contentType ? { "content-type": contentType } : {} }), {
    aws: { signQuery: true },
  });
  return signed.url;
}
