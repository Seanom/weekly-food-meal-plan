import type { Fetcher } from "./safeFetch";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export interface DownloadedImage {
  body: Buffer;
  ext: string;
}

/** The format of an image file by its first bytes, or undefined for anything that is not a safe photo format. */
export function sniffImage(body: Buffer): string | undefined {
  if (body.length < 12) return undefined;
  if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return "jpg";
  if (body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (body.subarray(0, 4).toString("latin1") === "GIF8") return "gif";
  if (body.subarray(0, 4).toString("latin1") === "RIFF" && body.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  if (body.subarray(4, 12).toString("latin1") === "ftypavif") return "avif";
  return undefined;
}

/** Contentful serves AVIF unless asked otherwise. JPEG prints and opens everywhere. */
export function preferJpeg(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.endsWith("ctfassets.net") && parsed.searchParams.get("fm") === "avif") {
      parsed.searchParams.set("fm", "jpg");
      return parsed.href;
    }
  } catch {
    // Not a URL: leave it for the caller to reject.
  }
  return url;
}

export async function downloadImage(fetcher: Fetcher, url: string): Promise<DownloadedImage> {
  const result = await fetcher(preferJpeg(url), { accept: "image/*,*/*;q=0.5", maxBytes: MAX_IMAGE_BYTES });
  const ext = sniffImage(result.body);
  if (!ext) throw new Error("The photo is not a supported image.");
  return { body: result.body, ext };
}
