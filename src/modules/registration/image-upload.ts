export const REGISTRATION_IMAGE_BUCKET = "private-registration-images";
export const REGISTRATION_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type RegistrationImageCheck =
  | { ok: true; mime: string; ext: string }
  | { ok: false; reason: "type" | "size" | "empty" };

export function checkRegistrationImage(mime: string, size: number): RegistrationImageCheck {
  const ext = IMAGE_TYPES[mime];
  if (!ext) return { ok: false, reason: "type" };
  if (!(size > 0)) return { ok: false, reason: "empty" };
  if (size > REGISTRATION_IMAGE_MAX_BYTES) return { ok: false, reason: "size" };
  return { ok: true, mime, ext };
}

export function validateRegistrationImage(bytes: Uint8Array): RegistrationImageCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > REGISTRATION_IMAGE_MAX_BYTES) return { ok: false, reason: "size" };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ok: true, mime: "image/jpeg", ext: "jpg" };
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)) {
    return { ok: true, mime: "image/png", ext: "png" };
  }
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") {
    return { ok: true, mime: "image/webp", ext: "webp" };
  }
  return { ok: false, reason: "type" };
}

export function isSafeRegistrationImagePath(path: string, editionCode?: string): boolean {
  const match = /^([A-Za-z0-9_-]+)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/i.exec(path);
  return !!match && (!editionCode || match[1] === editionCode);
}
