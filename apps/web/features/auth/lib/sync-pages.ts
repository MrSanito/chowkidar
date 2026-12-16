import { encryptToken } from "@mpp/crypto";
import { prisma } from "@mpp/db";
import { fetchManagedPages } from "@mpp/meta";
import { getStorage, isCloudinaryConfigured } from "@/lib/storage";

/**
 * Syncs all Facebook Pages (and linked Instagram Business accounts) for a user.
 * Encrypts each page token at rest and caches each Page's profile picture in Cloudinary
 * so the avatar URL doesn't expire.
 */
export async function syncUserPages(userId: string, userAccessToken: string): Promise<number> {
  const pages = await fetchManagedPages(userAccessToken);
  const storage = getStorage();
  const useCloudinary = isCloudinaryConfigured();
  const now = new Date();

  await Promise.all(
    pages.map(async (page) => {
      let persistedAvatarUrl = page.avatarUrl;

      if (page.avatarUrl && useCloudinary) {
        try {
          const uploaded = await storage.putFromRemoteUrl(
            page.avatarUrl,
            `page_${page.fbPageId}`,
            "chowkidar/avatars"
          );
          persistedAvatarUrl = uploaded.url;
        } catch (err) {
          console.warn(
            `Cloudinary avatar mirror failed for ${page.name}, falling back to Meta URL:`,
            err instanceof Error ? err.message : err
          );
        }
      }

      await prisma.page.upsert({
        where: {
          userId_fbPageId: {
            userId,
            fbPageId: page.fbPageId,
          },
        },
        update: {
          name: page.name,
          pageTokenEnc: encryptToken(page.pageToken),
          igUserId: page.igUserId,
          igUsername: page.igUsername,
          ...(persistedAvatarUrl ? { avatarUrl: persistedAvatarUrl } : {}),
          status: "active",
          lastSyncedAt: now,
        },
        create: {
          userId,
          fbPageId: page.fbPageId,
          name: page.name,
          pageTokenEnc: encryptToken(page.pageToken),
          igUserId: page.igUserId,
          igUsername: page.igUsername,
          avatarUrl: persistedAvatarUrl,
          status: "active",
          lastSyncedAt: now,
        },
      });
    })
  );

  return pages.length;
}
