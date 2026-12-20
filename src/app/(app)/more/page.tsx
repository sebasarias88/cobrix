"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useCurrentUser, useNotifications } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/domain/permissions";
import { navFor } from "@/components/layout/nav";
import { Avatar, Card } from "@/components/ui/primitives";
import { LogoutButton } from "@/components/layout/LogoutButton";

export default function MorePage() {
  const user = useCurrentUser();
  const { unread } = useNotifications();
  if (!user) return null;
  const items = navFor(user.role);
  return (
    <div className="mx-auto max-w-lg">
      <Card className="mb-4 flex items-center gap-3 p-4">
        <Avatar name={user.name} color={user.avatarColor} size="lg" />
        <div>
          <p className="font-display text-lg font-semibold">{user.name}</p>
          <p className="text-sm text-muted">{ROLE_LABEL[user.role]}</p>
        </div>
      </Card>
      <Card className="stagger divide-y divide-line overflow-hidden">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
            <i.icon className="size-5 text-muted" />
            <span className="flex-1 font-medium">{i.label}</span>
            {i.href === "/notifications" && unread > 0 && <span className="rounded-full bg-coral px-2 text-xs font-bold text-white">{unread}</span>}
            <ChevronRight className="size-4 text-faint" />
          </Link>
        ))}
      </Card>
      <div className="mt-4">
        <LogoutButton />
      </div>
    </div>
  );
}
