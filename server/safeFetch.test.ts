// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assertPublicUrl, createSafeFetcher, FetchError, isPrivateAddress } from "./safeFetch";

const publicLookup = async () => ["93.184.216.34"];

describe("isPrivateAddress", () => {
  it("flags loopback, private and link-local addresses", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const address of ["93.184.216.34", "172.32.0.1", "8.8.8.8", "2606:4700::1111"]) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });
});

describe("assertPublicUrl", () => {
  it("accepts a public http(s) page", async () => {
    await expect(assertPublicUrl("https://example.com/recipes/x", publicLookup)).resolves.toBeInstanceOf(URL);
  });

  it.each([
    ["a file address", "file:///etc/passwd"],
    ["an ftp address", "ftp://example.com/x"],
    ["localhost", "http://localhost:8787/api/recipes"],
    ["a loopback IP", "http://127.0.0.1/x"],
    ["a private IP", "http://192.168.0.1/x"],
    ["the cloud metadata address", "http://169.254.169.254/latest"],
    ["an IPv6 loopback", "http://[::1]/x"],
    ["a .local name", "http://printer.local/x"],
    ["not a URL", "banana"],
  ])("rejects %s", async (_label, url) => {
    await expect(assertPublicUrl(url, publicLookup)).rejects.toBeInstanceOf(FetchError);
  });

  it("rejects a name that resolves to a private address", async () => {
    await expect(assertPublicUrl("https://sneaky.example/x", async () => ["10.0.0.5"])).rejects.toThrow(/own network/);
  });
});

describe("createSafeFetcher", () => {
  const respond = (body: string, init: ResponseInit = {}) => new Response(body, { status: 200, ...init });

  it("returns the body and final address", async () => {
    const fetchImpl = vi.fn(async () => respond("<p>hi</p>", { headers: { "content-type": "text/html" } }));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    const result = await fetcher("https://example.com/a");
    expect(result.body.toString()).toBe("<p>hi</p>");
    expect(result.contentType).toBe("text/html");
    expect(result.url).toBe("https://example.com/a");
  });

  it("follows a redirect, checking each hop", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/b" } }))
      .mockResolvedValueOnce(respond("ok"));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    expect((await fetcher("https://example.com/a")).url).toBe("https://example.com/b");
  });

  it("refuses a redirect to a private address", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1:8787/api/recipes" } }));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    await expect(fetcher("https://example.com/a")).rejects.toThrow(/network|Local/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("gives up on a redirect loop", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: "/loop" } }));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    await expect(fetcher("https://example.com/a")).rejects.toThrow(/too many times/);
  });

  it("suggests pasting the page when the site refuses", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 403 }));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    await expect(fetcher("https://realfood.tesco.com/x")).rejects.toMatchObject({ canPasteHtml: true });
  });

  it("stops reading a page that is too large", async () => {
    const fetchImpl = vi.fn(async () => respond("x".repeat(2000)));
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    await expect(fetcher("https://example.com/a", { maxBytes: 1000 })).rejects.toThrow(/too large/);
  });

  it("reports a network failure plainly", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const fetcher = createSafeFetcher({ fetchImpl: fetchImpl as unknown as typeof fetch, lookup: publicLookup });
    await expect(fetcher("https://example.com/a")).rejects.toThrow(/Could not reach example.com/);
  });
});
