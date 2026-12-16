import { AppShell } from "@/components/app-shell";
import { ActivityView } from "@/components/views/activity-view";

export const dynamic = "force-dynamic";

export default function ActivityPage() {
  return (
    <AppShell>
      <ActivityView />
    </AppShell>
  );
}
