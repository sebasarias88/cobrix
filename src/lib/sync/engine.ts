"use client";

import { IS_DEMO } from "../config";
import { supabase } from "../supabase/client";
import { useDb, type DbTables, type OutboxOp, type RowTableKey } from "../store/db";
import { applyPending, onLocalChange } from "../store/write";
import { fromRow, organizationToSettings, PULL_ORDER, settingsToOrganization, TABLE_NAME, toRow } from "./mapping";

const PAGE = 1000;
const POLL_MS = 60_000;

/** True for errors that mean "no connection" (keep the change queued) rather than "the server refused it". */
function isNetworkError(err: { message?: string; code?: string } | null | undefined) {
  if (!err) return false;
  const m = (err.message ?? "").toLowerCase();
  return !err.code && (m.includes("fetch") || m.includes("network") || m.includes("load failed") || m.includes("timeout"));
}

async function fetchAll(table: string, orderBy: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase().from(table).select("*").order(orderBy, { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function sendOp(op: OutboxOp) {
  const db = supabase();
  if (op.table === "organization") {
    return db.from("settings").update(organizationToSettings(op.data)).eq("id", true);
  }
  const table = TABLE_NAME[op.table];
  const row = toRow(op.data);
  if (op.kind === "insert") {
    // ignoreDuplicates makes retries safe: a row that already arrived is not inserted twice.
    return db.from(table).upsert(row, { onConflict: table === "cash_bases" ? "date,route_id" : "id", ignoreDuplicates: true });
  }
  delete row.id;
  return db.from(table).update(row).eq("id", op.rowId);
}

let flushing: Promise<void> | null = null;

/** Sends queued changes in order. Stops at the first connection problem; drops (and reports) refused ones. */
export function flush(): Promise<void> {
  if (IS_DEMO) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    while (true) {
      const op = useDb.getState().outbox[0];
      if (!op) break;
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      const { error } = await sendOp(op);
      if (error && isNetworkError(error)) break;
      useDb.setState((s) => ({
        outbox: s.outbox.filter((o) => o.id !== op.id),
        syncErrors: error
          ? [{ at: new Date().toISOString(), table: op.table, message: error.message }, ...s.syncErrors].slice(0, 30)
          : s.syncErrors,
      }));
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Downloads everything this user may see and rebuilds the local copy (plus changes not yet uploaded). */
export async function pullAll(): Promise<void> {
  if (IS_DEMO) return;
  useDb.setState({ syncing: true });
  try {
    await flush();
    const db = supabase();
    const settings = await db.from("settings").select("*").maybeSingle();
    if (settings.error) throw settings.error;

    const tables: Partial<DbTables> = {};
    for (const key of PULL_ORDER) {
      if (key === "audit") {
        const { data, error } = await db.from("audit_log").select("*").order("at", { ascending: false }).limit(500);
        if (error) {
          tables.audit = []; // collectors cannot read the audit log
        } else {
          tables.audit = (data ?? []).map((r) => fromRow(r));
        }
        continue;
      }
      const orderBy = key === "users" || key === "routes" || key === "clients" || key === "loans" ? "created_at" : key === "payments" ? "paid_at" : key === "visits" ? "visited_at" : key === "cashBases" || key === "expenses" || key === "cashClosings" ? "date" : "created_at";
      try {
        const rows = await fetchAll(TABLE_NAME[key], orderBy);
        (tables as Record<string, unknown>)[key] = rows.map((r) => fromRow(r));
      } catch (err) {
        // Capital movements are for managers only; the rest must load.
        if (key === "capitalMovements") tables.capitalMovements = [];
        else throw err;
      }
    }
    if (settings.data) tables.organization = settingsToOrganization(settings.data);

    const loans = (tables.loans ?? []) as DbTables["loans"];
    const payments = (tables.payments ?? []) as DbTables["payments"];
    tables.counters = {
      loan: loans.reduce((m, l) => Math.max(m, Number(l.code.replace(/\D/g, "")) || 0), 0),
      receipt: payments.reduce((m, p) => Math.max(m, p.receiptNo), 0),
    };

    const outbox = useDb.getState().outbox;
    useDb.setState({ ...applyPending(tables, outbox), lastSyncAt: new Date().toISOString() });
  } finally {
    useDb.setState({ syncing: false });
  }
}

let started = false;

/** Keeps the phone and the server in step: on start, when the connection returns, when the app is reopened and every minute. */
export function startSync() {
  if (IS_DEMO || started || typeof window === "undefined") return () => undefined;
  started = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const soon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => flush().catch(() => undefined), 400);
  };
  onLocalChange(soon);

  const refresh = () => pullAll().catch(() => undefined);
  const setOnline = () => {
    useDb.setState({ online: navigator.onLine });
    if (navigator.onLine) refresh();
  };
  const onVisible = () => document.visibilityState === "visible" && refresh();
  window.addEventListener("online", setOnline);
  window.addEventListener("offline", setOnline);
  document.addEventListener("visibilitychange", onVisible);
  const poll = setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
  useDb.setState({ online: navigator.onLine });
  refresh();

  return () => {
    started = false;
    onLocalChange(() => undefined);
    window.removeEventListener("online", setOnline);
    window.removeEventListener("offline", setOnline);
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(poll);
  };
}

export const SYNC_TABLES: RowTableKey[] = PULL_ORDER;
