import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import https from "node:https";
import path from "node:path";

export interface StoredFile {
  url: string;
  thumbUrl: string;
  sizeBytes: number;
  publicId?: string;
}

export interface StorageProvider {
  readonly kind: "cloudinary" | "local";
  put(buffer: Buffer, filename: string, mimeType: string, folder?: string): Promise<StoredFile>;
  putFromRemoteUrl(remoteUrl: string, publicId: string, folder?: string): Promise<StoredFile>;
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(params: Record<string, string>, apiSecret: string): string {
  const serialized = Object.keys(params)
    .filter((k) => params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(`${serialized}${apiSecret}`).digest("hex");
}

function buildThumbUrl(secureUrl: string): string {
  if (!secureUrl.includes("/upload/")) return secureUrl;
  return secureUrl.replace("/upload/", "/upload/c_fill,w_480,h_480,q_auto,f_auto/");
}

function postFormUrlEncoded(
  urlStr: string,
  body: string,
  timeoutMs = 60_000
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const req = https.request(
      url,
      {
        method: "POST",
        family: 4, // Force IPv4 on Windows networks
        timeout: timeoutMs,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            text: Buffer.concat(chunks).toString("utf8"),
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Cloudinary upload timed out after ${timeoutMs}ms`));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

class CloudinaryStorage implements StorageProvider {
  readonly kind = "cloudinary" as const;

  constructor(private readonly cfg: CloudinaryConfig) {}

  private async upload(
    fileField: string,
    opts: { folder: string; publicId?: string; overwrite?: boolean }
  ): Promise<StoredFile> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signParams: Record<string, string> = {
      folder: opts.folder,
      timestamp,
      ...(opts.publicId ? { public_id: opts.publicId } : {}),
      ...(opts.overwrite ? { overwrite: "true" } : {}),
    };
    const signature = signCloudinaryParams(signParams, this.cfg.apiSecret);

    const form = new URLSearchParams({
      file: fileField,
      api_key: this.cfg.apiKey,
      timestamp,
      signature,
      folder: opts.folder,
      ...(opts.publicId ? { public_id: opts.publicId } : {}),
      ...(opts.overwrite ? { overwrite: "true" } : {}),
    });

    const endpoint = `https://api.cloudinary.com/v1_1/${this.cfg.cloudName}/image/upload`;
    const res = await postFormUrlEncoded(endpoint, form.toString());
    const data = JSON.parse(res.text || "{}") as {
      secure_url?: string;
      bytes?: number;
      public_id?: string;
      error?: { message?: string };
    };

    if (res.status < 200 || res.status >= 300 || !data.secure_url) {
      throw new Error(data.error?.message || `Cloudinary upload failed (HTTP ${res.status})`);
    }

    return {
      url: data.secure_url,
      thumbUrl: buildThumbUrl(data.secure_url),
      sizeBytes: data.bytes ?? 0,
      publicId: data.public_id,
    };
  }

  async put(
    buffer: Buffer,
    _filename: string,
    mimeType: string,
    folder = "chowkidar/posts"
  ): Promise<StoredFile> {
    const dataUri = `data:${mimeType};base64,${buffer.toString("base64")}`;
    return this.upload(dataUri, { folder });
  }

  async putFromRemoteUrl(
    remoteUrl: string,
    publicId: string,
    folder = "chowkidar/avatars"
  ): Promise<StoredFile> {
    return this.upload(remoteUrl, { folder, publicId, overwrite: true });
  }
}

class LocalDiskStorage implements StorageProvider {
  readonly kind = "local" as const;
  private uploadDir = path.join(process.cwd(), "public", "uploads");

  async put(buffer: Buffer, filename: string, mimeType: string): Promise<StoredFile> {
    await mkdir(this.uploadDir, { recursive: true });
    const ext = MIME_TO_EXT[mimeType] ?? (filename.split(".").pop()?.toLowerCase() || "jpg");
    const safeName = `${Date.now()}-${randomUUID().slice(0, 8)}.${ext.replace(/[^a-z0-9]/g, "")}`;
    const fullPath = path.join(this.uploadDir, safeName);
    await writeFile(fullPath, buffer);
    const publicUrl = `/uploads/${safeName}`;
    return {
      url: publicUrl,
      thumbUrl: publicUrl,
      sizeBytes: buffer.byteLength,
    };
  }

  async putFromRemoteUrl(remoteUrl: string): Promise<StoredFile> {
    return { url: remoteUrl, thumbUrl: remoteUrl, sizeBytes: 0 };
  }
}

export function getStorage(): StorageProvider {
  const cfg = getCloudinaryConfig();
  if (cfg) {
    return new CloudinaryStorage(cfg);
  }
  return new LocalDiskStorage();
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryConfig() !== null;
}
