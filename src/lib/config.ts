/**
 * Cobrix runs in two modes:
 * - demo: no server, sample data saved in the browser (to show the product to new lenders).
 * - live: data in this install's own Supabase project.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true" || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY;
