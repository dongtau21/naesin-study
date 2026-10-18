import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("manifest", () => {
  it("describes the installable app", () => {
    const m = manifest();
    expect(m.name).toBe("경성을 명문고로");
    expect(m.short_name).toBe("경성을 명문고로");
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.background_color).toBe("#FF8FAE"); // the icon's pink
    expect(m.theme_color).toBe("#FFFFFF");
    expect(m.lang).toBe("ko");
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });
});
