"use client";

import { useEffect, type ReactNode } from "react";
import { useDb } from "@/lib/store/db";
import { demoService } from "@/lib/services";
import { Toaster } from "@/components/ui/overlay";
import { LogoMark } from "@/components/brand/Logo";
import { listenForInstallPrompt } from "@/lib/install";

export function AppProviders({ children }: { children: ReactNode }) {
  const hydrated = useDb((s) => s.hydrated);
  const theme = useDb((s) => s.theme);

  useEffect(() => {
    Promise.resolve(useDb.persist.rehydrate()).then(() => {
      if (!useDb.getState().seededAt) demoService.reset();
      useDb.setState({ hydrated: true });
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0b1622" : "#f3f6f8");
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
