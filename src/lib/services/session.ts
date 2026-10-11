import { useDb } from "../store/db";
import { latency } from "./base";

export const sessionService = {
  async login(userId: string) {
    await latency(350);
    useDb.setState({ session: { userId, startedAt: new Date().toISOString() } });
  },
  logout() {
    useDb.setState({ session: null });
  },
  setTheme(theme: "dark" | "light") {
    useDb.setState({ theme });
  },
};
