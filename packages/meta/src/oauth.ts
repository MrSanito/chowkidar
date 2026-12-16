import { metaGetJson } from "./http";

const DEFAULT_GRAPH_VERSION = "v22.0";

export function getGraphVersion(): string {
  return process.env.META_GRAPH_VERSION || DEFAULT_GRAPH_VERSION;
}

export function getGraphBaseUrl(): string {
  return `https://graph.facebook.com/${getGraphVersion()}`;
}

function getMetaOAuthConfig() {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  const redirectUri = process.env.META_REDIRECT_URI;

  if (!appId || !appSecret || !redirectUri) {
    throw new Error("Missing META_APP_ID, META_APP_SECRET, or META_REDIRECT_URI.");
  }

  return { appId, appSecret, redirectUri };
}

export const FACEBOOK_SCOPES = [
  "public_profile",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
  "business_management",
] as const;

export function getFacebookAuthUrl(state: string): string {
  const { appId, redirectUri } = getMetaOAuthConfig();
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: "code",
    scope: FACEBOOK_SCOPES.join(","),
  });

  return `https://www.facebook.com/${getGraphVersion()}/dialog/oauth?${params.toString()}`;
}

export async function exchangeCodeForShortToken(code: string): Promise<string> {
  const { appId, appSecret, redirectUri } = getMetaOAuthConfig();
  const params = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code,
  });

  const data = await metaGetJson<{ access_token: string }>(
    `${getGraphBaseUrl()}/oauth/access_token?${params.toString()}`,
    "oauth/access_token"
  );
  return data.access_token;
}

export async function exchangeForLongLivedToken(
  shortLivedToken: string
): Promise<{ accessToken: string; expiresIn?: number }> {
  const { appId, appSecret } = getMetaOAuthConfig();
  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken,
  });

  const data = await metaGetJson<{ access_token: string; expires_in?: number }>(
    `${getGraphBaseUrl()}/oauth/access_token?${params.toString()}`,
    "fb_exchange_token"
  );

  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in,
  };
}

export async function fetchMetaProfile(
  accessToken: string
): Promise<{ id: string; name: string }> {
  const params = new URLSearchParams({
    fields: "id,name",
    access_token: accessToken,
  });

  return metaGetJson<{ id: string; name: string }>(
    `${getGraphBaseUrl()}/me?${params.toString()}`,
    "GET /me"
  );
}
