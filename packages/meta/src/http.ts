import https from "node:https";

const DEFAULT_TIMEOUT_MS = 30_000;

export interface MetaHttpResponse {
  status: number;
  ok: boolean;
  text: string;
}

function requestOnce(urlStr: string, timeoutMs: number): Promise<MetaHttpResponse> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const req = https.request(
      url,
      {
        method: "GET",
        family: 4, // Force IPv4 to avoid IPv6 stalls on Windows networks
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const status = res.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Meta API request timed out after ${timeoutMs}ms (${url.hostname})`));
    });

    req.on("error", reject);
    req.end();
  });
}

/**
 * Reliable IPv4-only HTTPS GET helper with a 30s timeout and 1 automatic retry
 * for slower/intermittent internet connections (avoids undici's 10s connect timeout).
 */
export async function metaGetJson<T>(urlStr: string, context: string): Promise<T> {
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await requestOnce(urlStr, DEFAULT_TIMEOUT_MS);
      const data = JSON.parse(res.text) as T & {
        error?: { message?: string; type?: string; code?: number };
      };

      if (!res.ok || data.error) {
        const msg = data.error?.message || `HTTP ${res.status}`;
        throw new Error(`Meta API error (${context}): ${msg}`);
      }

      return data;
    } catch (err) {
      lastErr = err;
      const isMetaApiError =
        err instanceof Error && err.message.startsWith("Meta API error (");
      if (isMetaApiError || attempt === 1) {
        throw err;
      }
      // Small backoff before retrying transient network/timeout errors
      await new Promise((r) => setTimeout(r, 700));
    }
  }

  throw lastErr;
}
