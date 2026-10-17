import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => cleanup());

// next/link needs the App Router at runtime; in unit tests a plain anchor is enough.
vi.mock("next/link", async () => {
  const React = await import("react");
  return {
    default: React.forwardRef<HTMLAnchorElement, Record<string, unknown>>(function Link(props, ref) {
      const { href, children, transitionTypes: _t, prefetch: _p, replace: _r, scroll: _s, ...rest } = props;
      void _t; void _p; void _r; void _s;
      return React.createElement("a", { ...rest, href: String(href), ref }, children as React.ReactNode);
    }),
  };
});
