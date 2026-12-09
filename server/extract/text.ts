import * as cheerio from "cheerio";

/** Turns a snippet of HTML into plain text, keeping paragraph and line breaks as newlines. */
export function htmlToText(html: string): string {
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "");
  const text = cheerio.load(`<body>${withBreaks}</body>`)("body").text();
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

/** Plain text on one line, with HTML tags and entities removed. */
export function cleanLine(value: string): string {
  return htmlToText(value).replace(/\s+/g, " ").trim();
}

export function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

/** First string in a value that may be a string, an array of strings, or an object with a name. */
export function firstString(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof value === "object" && value !== null) {
    return asString((value as Record<string, unknown>).name);
  }
  return asString(value);
}
