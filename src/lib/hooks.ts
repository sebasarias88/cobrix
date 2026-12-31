"use client";

import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useDb, type DbTables } from "./store/db";
import { buildIndex } from "./domain/analytics";
import { buildNotifications } from "./domain/notifications";
import { todayKey } from "./domain/calendar";

/** The current calendar day; refreshes when the app regains focus after midnight. */
export function useToday() {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const check = () => setToday(todayKey());
    window.addEventListener("focus", check);
    const t = setInterval(check, 60_000);
    return () => {
      window.removeEventListener("focus", check);
      clearInterval(t);
    };
  }, []);
  return today;
}

export function useTables(): DbTables {
  return useDb(
    useShallow((s) => ({
      organization: s.organization,
      users: s.users,
      routes: s.routes,
      clients: s.clients,
      loans: s.loans,
      payments: s.payments,
      visits: s.visits,
      expenses: s.expenses,
      cashBases: s.cashBases,
      cashClosings: s.cashClosings,
      audit: s.audit,
      collaterals: s.collaterals,
      clientFiles: s.clientFiles,
      capitalMovements: s.capitalMovements,
      counters: s.counters,
    })),
  );
}

export function useCurrentUser() {
  const session = useDb((s) => s.session);
  const users = useDb((s) => s.users);
  return useMemo(() => users.find((u) => u.id === session?.userId) ?? null, [users, session]);
}

/** Tables + memoized index of derived state (loan balances, scores, lookups). */
export function useData() {
  const t = useTables();
  const today = useToday();
  const idx = useMemo(
    () => buildIndex(t, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t.loans, t.payments, t.visits, t.clients, t.routes, t.users, t.organization, today],
  );
  return { t, idx, today };
}

/** Routes visible to the current user (collectors only see their own). */
export function useVisibleRoutes() {
  const user = useCurrentUser();
  const routes = useDb((s) => s.routes);
  return useMemo(
    () => routes.filter((r) => r.active && (user?.role !== "collector" || r.collectorId === user.id)),
    [routes, user],
  );
}

export function useNotifications() {
  const { t, idx, today } = useData();
  const user = useCurrentUser();
  const read = useDb((s) => s.readNotifications);
  return useMemo(() => {
    const list = buildNotifications(t, idx, today, user);
    const readSet = new Set(read);
    const items = list.map((n) => ({ ...n, read: readSet.has(n.id) }));
    return { items, unread: items.filter((n) => !n.read).length };
  }, [t, idx, today, user, read]);
}

/**
 * True when the business works with a single route (the usual case for one lender collecting alone):
 * route pickers, per-route breakdowns and route names add nothing then, so screens hide them.
 */
export function useSingleRoute() {
  const routes = useDb((s) => s.routes);
  return useMemo(() => routes.filter((r) => r.active).length <= 1, [routes]);
}
