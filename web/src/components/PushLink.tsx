"use client";

import Link from "next/link";
import { useRef, type ComponentProps, type MouseEvent } from "react";

type Props = Omit<ComponentProps<typeof Link>, "transitionTypes">;

/** A link to a deeper screen: slides in from the right, and a second tap during the slide is ignored. */
export function PushLink({ onClick, ...rest }: Props) {
  const lastTap = useRef(0);

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      e.preventDefault();
      return;
    }
    lastTap.current = now;
    onClick?.(e);
  }

  return <Link {...rest} transitionTypes={["nav-forward"]} onClick={handleClick} />;
}
