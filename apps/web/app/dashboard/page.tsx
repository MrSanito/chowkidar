import { AppShell } from "@/components/app-shell";
import { TodayView } from "@/components/views/today-view";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <AppShell>
      <TodayView />
    </AppShell>
  );
}
