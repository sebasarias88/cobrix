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
