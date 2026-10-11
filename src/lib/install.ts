"use client";

import { create } from "zustand";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const useInstall = create<{ event: BeforeInstallPromptEvent | null; installed: boolean }>(() => ({ event: null, installed: false }));

export function listenForInstallPrompt() {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    useInstall.setState({ event: e as BeforeInstallPromptEvent });
  };
  const onInstalled = () => useInstall.setState({ event: null, installed: true });
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export async function promptInstall() {
  const ev = useInstall.getState().event;
  if (!ev) return false;
  await ev.prompt();
  const choice = await ev.userChoice;
  useInstall.setState({ event: null, installed: choice.outcome === "accepted" });
  return choice.outcome === "accepted";
}
