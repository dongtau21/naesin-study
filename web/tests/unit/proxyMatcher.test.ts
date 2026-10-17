import { describe, expect, it } from "vitest";
import { config } from "@/proxy";

const runsOn = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("proxy matcher", () => {
  it("guards app pages, including ones whose names end like file extensions", () => {
    for (const p of ["/", "/login", "/waiting", "/settxt", "/topico", "/history"]) expect(runsOn(p)).toBe(true);
  });

  it("skips static files", () => {
    for (const p of ["/_next/static/x.js", "/icons/icon-192.png", "/manifest.webmanifest", "/a.png", "/f.woff2"]) {
      expect(runsOn(p)).toBe(false);
    }
  });
});
