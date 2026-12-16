export interface MediaItem {
  id: string;
  type: "image" | "video";
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  hash: string;
  altText?: string | null;
  isCover?: boolean;
}

export function parseMedia(json: unknown): MediaItem[] {
  if (!Array.isArray(json)) return [];
  return json.filter(
    (item): item is MediaItem =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).url === "string"
  ).map((item, idx) => ({
    id: item.id || `m-${idx}`,
    type: item.type === "video" ? "video" : "image",
    url: item.url,
    thumbUrl: item.thumbUrl || item.url,
    width: typeof item.width === "number" ? item.width : 1200,
    height: typeof item.height === "number" ? item.height : 900,
    sizeBytes: typeof item.sizeBytes === "number" ? item.sizeBytes : 0,
    hash: item.hash || `h-${idx}`,
    altText: item.altText ?? null,
    isCover: Boolean(item.isCover),
  }));
}
