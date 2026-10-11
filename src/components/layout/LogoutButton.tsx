"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { sessionService } from "@/lib/services";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      onClick={() => {
        sessionService.logout();
        router.replace("/login");
      }}
      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-coral hover:bg-coral-soft"
    >
      <LogOut className="size-5" /> Cerrar sesión
    </button>
  );
}
