import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export interface FetchResult {
  status: number;
  /** The address after any redirects. */
  url: string;
  contentType: string;
  body: Buffer;
}

export type Fetcher = (url: string, options?: { accept?: string; maxBytes?: number }) => Promise<FetchResult>;

/** A problem fetching a page that is worth showing to the user as it is. */
export class FetchError extends Error {
  constructor(
    message: string,
    /** Whether pasting the page's source instead could get round it. */
    readonly canPasteHtml = false,
  ) {
    super(message);
    this.name = "FetchError";
  }
}

const MAX_REDIRECTS = 5;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 20_000;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function ipv4IsPrivate(address: string): boolean {
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** Loopback, private, link-local and other addresses a recipe site should never resolve to. */
export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsPrivate(address);
  if (family === 6) {
    const lower = address.toLowerCase();
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return ipv4IsPrivate(mapped[1]);
    return (
      lower === "::" ||
      lower === "::1" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      /^fe[89ab]/.test(lower)
    );
  }
  return true;
}

export type Lookup = (hostname: string) => Promise<string[]>;

const defaultLookup: Lookup = async (hostname) => (await dnsLookup(hostname, { all: true })).map((entry) => entry.address);

/** Throws unless the address is an http(s) page on the public internet. */
export async function assertPublicUrl(rawUrl: string, lookup: Lookup = defaultLookup): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new FetchError("That is not a valid web address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchError("Only http and https addresses can be imported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new FetchError("Local addresses cannot be imported.");
  }
  const addresses = isIP(host) ? [host] : await lookup(host).catch(() => []);
  if (addresses.length === 0) throw new FetchError(`Could not find ${host}.`);
  if (addresses.some(isPrivateAddress)) throw new FetchError("Addresses on your own network cannot be imported.");
  return url;
}

async function readCapped(response: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new FetchError("The page is too large to import.");
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new FetchError("The page is too large to import.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export interface SafeFetchOptions {
  fetchImpl?: typeof fetch;
  lookup?: Lookup;
}

/** A fetcher that only reaches public http(s) pages, with redirect, size and time limits. */
export function createSafeFetcher({ fetchImpl = fetch, lookup }: SafeFetchOptions = {}): Fetcher {
  return async (rawUrl, { accept = "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5", maxBytes = DEFAULT_MAX_BYTES } = {}) => {
    let current = rawUrl;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = await assertPublicUrl(current, lookup);
      let response: Response;
      try {
        response = await fetchImpl(url, {
          redirect: "manual",
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { "user-agent": USER_AGENT, accept, "accept-language": "en-GB,en;q=0.8" },
        });
      } catch {
        throw new FetchError(`Could not reach ${url.hostname}.`);
      }
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new FetchError("The site redirected without saying where.");
        current = new URL(location, url).href;
        continue;
      }
      if (response.status === 403 || response.status === 429 || response.status === 401) {
        throw new FetchError(
          `${url.hostname} refused the request (${response.status}). Open the page in your browser, view its source and paste it instead.`,
          true,
        );
      }
      if (!response.ok) throw new FetchError(`${url.hostname} answered ${response.status}.`);
      return {
        status: response.status,
        url: url.href,
        contentType: response.headers.get("content-type") ?? "",
        body: await readCapped(response, maxBytes),
      };
    }
    throw new FetchError("The page redirected too many times.");
  };
}
