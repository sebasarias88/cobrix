import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Cobrix renders on the phone with data from Supabase, so it needs no server-side page cache (ISR).
export default defineCloudflareConfig();
