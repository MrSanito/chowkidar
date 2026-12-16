"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PageInsightsModal } from "@/components/page-insights-modal";
import { ToastViewport } from "@/components/ui/toast-viewport";
import { CreatePostPanel } from "@/components/upload/create-post-panel";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <PageInsightsModal />
      <CreatePostPanel />
      <ToastViewport />
    </QueryClientProvider>
  );
}
