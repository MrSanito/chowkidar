export type PublishChannelInput = {
  channel: "facebook" | "instagram" | "story";
  caption: string;
  photoUrls: string[];
  fbPageId?: string;
  pageAccessToken?: string;
  igUserId?: string;
  scheduledAt?: Date | null;
};

export type PublishChannelResult = {
  channel: "facebook" | "instagram" | "story";
  ok: boolean;
  externalId?: string;
  error?: string;
};

export interface MetaPublisher {
  readonly mode: "mock" | "graph";
  publish(input: PublishChannelInput): Promise<PublishChannelResult>;
}

/**
 * Default safe publisher used when real publishing is disabled or not yet wired
 * for public HTTPS media URLs (e.g. local disk /uploads in dev).
 */
class MockPublisher implements MetaPublisher {
  readonly mode = "mock" as const;

  async publish(input: PublishChannelInput): Promise<PublishChannelResult> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const externalId = `mock_${input.channel}_${Date.now()}`;
    return {
      channel: input.channel,
      ok: true,
      externalId,
    };
  }
}

/**
 * Real Meta Graph API publisher.
 * Activated when ENABLE_GRAPH_PUBLISH=true and media URLs are public HTTPS URLs.
 */
class GraphPublisher implements MetaPublisher {
  readonly mode = "graph" as const;

  async publish(input: PublishChannelInput): Promise<PublishChannelResult> {
    const version = process.env.META_GRAPH_VERSION || "v22.0";
    const base = `https://graph.facebook.com/${version}`;

    if (input.channel === "facebook") {
      if (!input.fbPageId || !input.pageAccessToken) {
        return {
          channel: input.channel,
          ok: false,
          error: "Facebook Page connected nahi hai. Settings se Reconnect karo.",
        };
      }

      const publicUrls = input.photoUrls.filter((u) => /^https:\/\//i.test(u));
      if (input.photoUrls.length > 0 && publicUrls.length === 0) {
        return {
          channel: input.channel,
          ok: false,
          error:
            "Local upload URLs Meta fetch nahi kar sakta. R2/Cloudinary configure karo ya mock mode use karo.",
        };
      }

      try {
        // Text-only post
        if (publicUrls.length === 0) {
          const body = new URLSearchParams({
            message: input.caption,
            access_token: input.pageAccessToken,
          });
          if (input.scheduledAt) {
            body.set("published", "false");
            body.set("scheduled_publish_time", String(Math.floor(input.scheduledAt.getTime() / 1000)));
          }
          const res = await fetch(`${base}/${input.fbPageId}/feed`, { method: "POST", body });
          const json = (await res.json()) as { id?: string; error?: { message?: string; code?: number } };
          if (!res.ok || json.error || !json.id) {
            return {
              channel: input.channel,
              ok: false,
              error: mapMetaError(json.error?.code, json.error?.message),
            };
          }
          return { channel: input.channel, ok: true, externalId: json.id };
        }

        // Single photo
        if (publicUrls.length === 1) {
          const body = new URLSearchParams({
            url: publicUrls[0]!,
            caption: input.caption,
            access_token: input.pageAccessToken,
          });
          if (input.scheduledAt) {
            body.set("published", "false");
            body.set("scheduled_publish_time", String(Math.floor(input.scheduledAt.getTime() / 1000)));
          }
          const res = await fetch(`${base}/${input.fbPageId}/photos`, { method: "POST", body });
          const json = (await res.json()) as { id?: string; post_id?: string; error?: { message?: string; code?: number } };
          if (!res.ok || json.error) {
            return {
              channel: input.channel,
              ok: false,
              error: mapMetaError(json.error?.code, json.error?.message),
            };
          }
          return { channel: input.channel, ok: true, externalId: json.post_id ?? json.id };
        }

        // Multi-photo post: upload unpublished, then attach to /feed
        const photoIds: string[] = [];
        for (const url of publicUrls.slice(0, 10)) {
          const body = new URLSearchParams({
            url,
            published: "false",
            access_token: input.pageAccessToken,
          });
          const res = await fetch(`${base}/${input.fbPageId}/photos`, { method: "POST", body });
          const json = (await res.json()) as { id?: string; error?: { message?: string; code?: number } };
          if (!res.ok || json.error || !json.id) {
            return {
              channel: input.channel,
              ok: false,
              error: mapMetaError(json.error?.code, json.error?.message),
            };
          }
          photoIds.push(json.id);
        }

        const feedBody = new URLSearchParams({
          message: input.caption,
          attached_media: JSON.stringify(photoIds.map((id) => ({ media_fbid: id }))),
          access_token: input.pageAccessToken,
        });
        if (input.scheduledAt) {
          feedBody.set("published", "false");
          feedBody.set(
            "scheduled_publish_time",
            String(Math.floor(input.scheduledAt.getTime() / 1000))
          );
        }
        const feedRes = await fetch(`${base}/${input.fbPageId}/feed`, {
          method: "POST",
          body: feedBody,
        });
        const feedJson = (await feedRes.json()) as { id?: string; error?: { message?: string; code?: number } };
        if (!feedRes.ok || feedJson.error || !feedJson.id) {
          return {
            channel: input.channel,
            ok: false,
            error: mapMetaError(feedJson.error?.code, feedJson.error?.message),
          };
        }
        return { channel: input.channel, ok: true, externalId: feedJson.id };
      } catch (err) {
        return {
          channel: input.channel,
          ok: false,
          error: err instanceof Error ? err.message : "Facebook request failed.",
        };
      }
    }

    // Instagram & Story are stubbed cleanly behind the interface until public HTTPS storage & IG flow are enabled
    return new MockPublisher().publish(input);
  }
}

function mapMetaError(code?: number, message?: string): string {
  if (code === 190) return "Facebook token expire ho gaya. Settings se Reconnect karo.";
  if (code === 200 || code === 10) return "Page publishing permission missing hai. Reconnect karo.";
  if (code === 4 || code === 17 || code === 32) return "Meta rate limit hit hui. Thodi der baad retry karo.";
  return message || "Meta API request failed.";
}

export function getMetaPublisher(): MetaPublisher {
  if (process.env.ENABLE_GRAPH_PUBLISH === "true") {
    return new GraphPublisher();
  }
  return new MockPublisher();
}
