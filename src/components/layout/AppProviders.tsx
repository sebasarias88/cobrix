"use client";

import { useEffect, type ReactNode } from "react";
import { useDb } from "@/lib/store/db";
import { IS_DEMO } from "@/lib/config";
import { demoService } from "@/lib/services";
import { startSync } from "@/lib/sync/engine";
import { supabase } from "@/lib/supabase/client";
import { Toaster } from "@/components/ui/overlay";
import { LogoMark } from "@/components/brand/Logo";
import { listenForInstallPrompt } from "@/lib/install";
import { subscribeToPush } from "@/lib/push";

function resolveTheme(theme: "system" | "dark" | "light") {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function AppProviders({ children }: { children: ReactNode }) {
  const hydrated = useDb((s) => s.hydrated);
  const theme = useDb((s) => s.theme);
  const sessionUser = useDb((s) => s.session?.userId ?? null);

  useEffect(() => {
    Promise.resolve(useDb.persist.rehydrate()).then(async () => {
      if (IS_DEMO) {
        if (!useDb.getState().seededAt) demoService.reset();
      } else {
        // The login is kept on the phone, so this also works without internet.
        const { data } = await supabase().auth.getSession();
        const userId = data.session?.user.id ?? null;
        if (!userId) useDb.setState({ session: null });
        else if (useDb.getState().session?.userId !== userId) useDb.setState({ session: { userId, startedAt: new Date().toISOString() } });
        supabase().auth.onAuthStateChange((event) => {
          if (event === "SIGNED_OUT") useDb.setState({ session: null });
        });
      }
      useDb.setState({ hydrated: true });
    });
  }, []);

  useEffect(() => {
    if (IS_DEMO || !hydrated || !sessionUser) return;
    if ("Notification" in window && Notification.permission === "granted") subscribeToPush().catch(() => undefined);
    return startSync();
  }, [hydrated, sessionUser]);

  useEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(theme);
      document.documentElement.dataset.theme = resolved;
      document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute("content", resolved === "dark" ? "#1a1c17" : "#f3f4ef");
    };
    apply();
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => listenForInstallPrompt(), []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <>
      {hydrated ? (
        children
      ) : (
        <div className="flex min-h-dvh items-center justify-center">
          <LogoMark className="size-14 animate-pulse" />
        </div>
      )}
      <Toaster />
    </>
  );
}
