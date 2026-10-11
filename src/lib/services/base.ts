import { useDb, uid } from "../store/db";
import type { AuditAction, User } from "../domain/types";

/** Small artificial latency so the UI behaves like it will against a real API. */
export const latency = (ms = 180) => new Promise((r) => setTimeout(r, ms));

export class ServiceError extends Error {}

export function currentUser(): User {
  const { session, users } = useDb.getState();
  const user = users.find((u) => u.id === session?.userId);
  if (!user) throw new ServiceError("No hay una sesión activa");
  return user;
}

export function audit(action: AuditAction, entityId: string | null, detail: string) {
  const user = currentUser();
  useDb.setState((s) => ({
    audit: [{ id: uid("aud"), at: new Date().toISOString(), userId: user.id, action, entityId, detail }, ...s.audit].slice(0, 2000),
  }));
}

/** Returns the device position when available (used to stamp payments with GPS). */
export function currentPosition(timeoutMs = 4000): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: timeoutMs },
    );
  });
}
