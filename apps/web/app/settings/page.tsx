import { AppShell } from "@/components/app-shell";
import { SettingsView } from "@/components/views/settings-view";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsView />
    </AppShell>
  );
}
