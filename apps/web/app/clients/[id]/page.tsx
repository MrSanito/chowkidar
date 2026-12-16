import { AppShell } from "@/components/app-shell";
import { ClientDetailView } from "@/components/views/client-detail-view";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AppShell>
      <ClientDetailView clientId={id} />
    </AppShell>
  );
}
