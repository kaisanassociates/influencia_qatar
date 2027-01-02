export const MEDIA_BUCKET = "public-media";

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const BROCHURE_TYPES: Record<string, string> = { "application/pdf": "pdf" };
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_BROCHURE_BYTES = 25 * 1024 * 1024;

export type UploadKind = "image" | "video" | "brochure";
export type UploadCheck = { ok: true; ext: string } | { ok: false; reason: "type" | "size" | "empty" };

/** Pre-flight check of what the browser claims. The bucket re-enforces mime type and size limits server-side. */
export function checkUpload(kind: UploadKind, mime: string, size: number): UploadCheck {
  const types = kind === "image" ? IMAGE_TYPES : kind === "video" ? VIDEO_TYPES : BROCHURE_TYPES;
  const maxBytes = kind === "image" ? MAX_IMAGE_BYTES : kind === "video" ? MAX_VIDEO_BYTES : MAX_BROCHURE_BYTES;
  const ext = types[mime];
  if (!ext) return { ok: false, reason: "type" };
  if (!(size > 0)) return { ok: false, reason: "empty" };
  if (size > maxBytes) return { ok: false, reason: "size" };
  return { ok: true, ext };
}

export const FOLDERS = ["gallery", "videos", "thumbnails", "testimonials", "blog", "editions", "branding", "registration-samples", "misc"] as const;
export type Folder = (typeof FOLDERS)[number];

/** Public URL for an object path; null-safe. Paths are validated to be relative and traversal-free. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path || path.includes("..") || path.startsWith("/")) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/${MEDIA_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}` : null;
}
export const isSafeMediaPath = (p: string) => /^[a-z]+\/[A-Za-z0-9_-]+\.(jpg|png|webp|avif|mp4|webm)$/.test(p);
export const isSafeEditionBrochurePath = (p: string | null | undefined): p is string =>
  typeof p === "string" && /^editions\/[A-Za-z0-9_-]+\.pdf$/.test(p);
