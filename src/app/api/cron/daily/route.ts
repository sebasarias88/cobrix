import * as webpush from "web-push";
import { adminClient, errorResponse, HttpError } from "@/lib/server/supabase";
import { fromRow, PULL_ORDER, settingsToOrganization, TABLE_NAME } from "@/lib/sync/mapping";
import { emptyTables, type DbTables } from "@/lib/store/tables";
import { buildIndex } from "@/lib/domain/analytics";
import { buildNotifications } from "@/lib/domain/notifications";
import type { User } from "@/lib/domain/types";

export const dynamic = "force-dynamic";

/** Today in Colombia, whatever time zone the server runs in. */
function bogotaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function loadTables(): Promise<DbTables> {
  const db = adminClient();
  const t = emptyTables();
  for (const key of PULL_ORDER) {
    if (key === "audit") continue;
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(TABLE_NAME[key]).select("*").range(from, from + 999);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    (t as unknown as Record<string, unknown>)[key] = rows.map((r) => fromRow(r));
  }
  const { data: settings } = await db.from("settings").select("*").maybeSingle();
  if (settings) t.organization = settingsToOrganization(settings);
  return t;
}

/**
 * Called once a day (7:00 a. m. Colombia) by a scheduled job with the CRON_SECRET.
 * Sends each person a phone notification with their collections of the day, promises and overdue clients.
 */
export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "No autorizado");
    const { NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
    if (!pub || !priv) throw new HttpError(500, "Faltan las llaves VAPID");
    webpush.setVapidDetails(subject || "mailto:soporte@cobrix.app", pub, priv);

    const db = adminClient();
    const { data: subs, error } = await db.from("push_subscriptions").select("*");
    if (error) throw error;
    if (!subs?.length) return Response.json({ sent: 0 });

    const today = bogotaToday();
    const t = await loadTables();
    const idx = buildIndex(t, today);
    let sent = 0;
    const gone: string[] = [];

    for (const sub of subs) {
      const user = t.users.find((u: User) => u.id === sub.user_id && u.active);
      if (!user) continue;
      const items = buildNotifications(t, idx, today, user).filter((n) => n.kind !== "cash_difference");
      if (!items.length) continue;
      const due = items.filter((n) => n.kind === "due_today");
      const overdue = items.filter((n) => n.kind === "overdue").length;
      const promises = items.filter((n) => n.kind === "promise").length;
      const title = due[0]?.title ?? items[0].title;
      const extra = [overdue && `${overdue} en mora`, promises && `${promises} promesas para hoy`].filter(Boolean).join(" · ");
      const body = [due[0]?.body ?? items[0].body, extra].filter(Boolean).join("\n");
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title, body, url: due[0]?.href ?? "/notifications" }),
          { TTL: 6 * 3600, urgency: "normal" },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(sub.id); // the phone uninstalled the app or revoked permission
      }
    }
    if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
    return Response.json({ sent, removed: gone.length, date: today });
  } catch (err) {
    return errorResponse(err);
  }
}
