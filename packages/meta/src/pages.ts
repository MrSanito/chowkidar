import { metaGetJson } from "./http";
import { getGraphBaseUrl } from "./oauth";

export interface MetaPage {
  fbPageId: string;
  name: string;
  pageToken: string;
  avatarUrl: string | null;
  igUserId: string | null;
  igUsername: string | null;
}

interface AccountsApiResponse {
  data?: Array<{
    id: string;
    name: string;
    access_token?: string;
    picture?: {
      data?: {
        url?: string;
      };
    };
    instagram_business_account?: {
      id: string;
      username?: string;
      profile_picture_url?: string;
    };
  }>;
  paging?: {
    next?: string;
  };
}

/**
 * Fetches all Facebook Pages managed by the user, including profile pictures,
 * following paging.next until complete.
 */
export async function fetchManagedPages(userAccessToken: string): Promise<MetaPage[]> {
  const pages: MetaPage[] = [];
  const params = new URLSearchParams({
    fields:
      "id,name,access_token,picture.type(large){url},instagram_business_account{id,username,profile_picture_url}",
    limit: "100",
    access_token: userAccessToken,
  });

  let nextUrl: string | undefined = `${getGraphBaseUrl()}/me/accounts?${params.toString()}`;

  while (nextUrl) {
    const body: AccountsApiResponse = await metaGetJson<AccountsApiResponse>(
      nextUrl,
      "GET /me/accounts"
    );

    for (const item of body.data ?? []) {
      if (!item.access_token) continue;
      const avatarUrl =
        item.picture?.data?.url ??
        item.instagram_business_account?.profile_picture_url ??
        null;

      pages.push({
        fbPageId: item.id,
        name: item.name,
        pageToken: item.access_token,
        avatarUrl,
        igUserId: item.instagram_business_account?.id ?? null,
        igUsername: item.instagram_business_account?.username ?? null,
      });
    }

    nextUrl = body.paging?.next;
  }

  return pages;
}
