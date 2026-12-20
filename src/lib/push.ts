"use client";

/** Local (on-device) notifications. Real Web Push needs a server with VAPID keys; the service worker already handles "push" events. */

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return "unsupported" as const;
  return Notification.requestPermission();
}

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos() {
  return typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export async function showLocalNotification(title: string, body: string, url = "/notifications") {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  const options: NotificationOptions & { data?: unknown } = { body, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: { url }, tag: url };
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    /* fall back below */
  }
  const n = new Notification(title, options);
  n.onclick = () => {
    window.focus();
    window.location.href = url;
  };
  return true;
}

function base64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Registers this phone to receive the daily push from the server (even with the app closed).
 * On iPhone this only works once Cobrix is added to the home screen (iOS 16.4+).
 */
export async function subscribeToPush(): Promise<boolean> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  const { IS_DEMO } = await import("./config");
  if (IS_DEMO) return false;
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  const { supabase } = await import("./supabase/client");
  const { data } = await supabase().auth.getUser();
  if (!data.user) return false;
  const { error } = await supabase()
    .from("push_subscriptions")
    .upsert(
      { user_id: data.user.id, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200) },
      { onConflict: "endpoint", ignoreDuplicates: true },
    );
  return !error;
}
