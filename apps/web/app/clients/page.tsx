import { AppShell } from "@/components/app-shell";
import { ClientsView } from "@/components/views/clients-view";

export const dynamic = "force-dynamic";

export default function ClientsPage() {
  return (
    <AppShell>
      <ClientsView />
    </AppShell>
  );
}
