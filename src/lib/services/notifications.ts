import { useDb } from "../store/db";

export const notificationService = {
  markRead(ids: string[]) {
    useDb.setState((s) => ({ readNotifications: Array.from(new Set([...s.readNotifications, ...ids])).slice(-500) }));
  },
};
