"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/hooks";
import { homeFor } from "@/components/layout/nav";

export default function Home() {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    router.replace(user ? homeFor(user.role) : "/login");
  }, [user, router]);
  return null;
}
