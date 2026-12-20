import { IS_DEMO } from "../config";
import type { Organization } from "../domain/types";
import { uid, useDb, type DbTables, type OutboxOp, type RowTableKey } from "./db";

type Row<K extends RowTableKey> = DbTables[K][number];

let flushHook: (() => void) | null = null;
/** The sync engine registers itself here so every local change triggers an upload. */
export function onLocalChange(fn: () => void) {
  flushHook = fn;
}

function enqueue(op: Omit<OutboxOp, "id" | "createdAt">) {
  if (IS_DEMO) return;
  useDb.setState((s) => {
    // An update to a row that is still waiting to be inserted is merged into that insert.
    const pending = s.outbox.findIndex((o) => o.table === op.table && o.rowId === op.rowId && o.kind === "insert");
    if (op.kind === "update" && pending >= 0) {
      const outbox = [...s.outbox];
      outbox[pending] = { ...outbox[pending], data: { ...outbox[pending].data, ...op.data } };
      return { outbox };
    }
    return { outbox: [...s.outbox, { ...op, id: uid(), createdAt: new Date().toISOString() }] };
  });
  flushHook?.();
}

/** Adds a row on this phone right away and queues it for the server. */
export function insertRow<K extends RowTableKey>(table: K, row: Row<K>) {
  useDb.setState((s) => ({ [table]: [...(s[table] as Row<K>[]), row] }) as Partial<DbTables>);
  enqueue({ table, kind: "insert", rowId: (row as { id: string }).id, data: row as unknown as Record<string, unknown> });
}

/** Changes some fields of a row on this phone right away and queues the change. */
export function updateRow<K extends RowTableKey>(table: K, id: string, patch: Partial<Row<K>>) {
  useDb.setState(
    (s) => ({ [table]: (s[table] as Row<K>[]).map((r) => ((r as { id: string }).id === id ? { ...r, ...patch } : r)) }) as Partial<DbTables>,
  );
  enqueue({ table, kind: "update", rowId: id, data: patch as Record<string, unknown> });
}

export function updateOrganization(patch: Partial<Organization>) {
  useDb.setState((s) => ({ organization: { ...s.organization, ...patch } }));
  enqueue({ table: "organization", kind: "update", rowId: "settings", data: patch as Record<string, unknown> });
}

/** Re-applies queued changes on top of freshly downloaded data so nothing typed offline is lost. */
export function applyPending(tables: Partial<DbTables>, outbox: OutboxOp[]): Partial<DbTables> {
  const next = { ...tables } as Record<string, unknown>;
  for (const op of outbox) {
    if (op.table === "organization") {
      if (next.organization) next.organization = { ...(next.organization as object), ...op.data };
      continue;
    }
    const list = (next[op.table] as { id: string }[] | undefined) ?? [];
    if (op.kind === "insert") {
      next[op.table] = list.some((r) => r.id === op.rowId) ? list : [...list, op.data];
    } else {
      next[op.table] = list.map((r) => (r.id === op.rowId ? { ...r, ...op.data } : r));
    }
  }
  return next as Partial<DbTables>;
}
