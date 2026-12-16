import { AppShell } from "@/components/app-shell";
import { PostDetailView } from "@/components/views/post-detail-view";

export const dynamic = "force-dynamic";

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AppShell>
      <PostDetailView postId={id} />
    </AppShell>
  );
}
