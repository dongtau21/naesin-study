import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: "primary" | "ghost" | "flat";
  busy?: boolean;
};

export function Button({ variant, busy = false, disabled, className, type = "button", ...rest }: Props) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={[styles.button, styles[variant], className].filter(Boolean).join(" ")}
    />
  );
}

/** The same look for a link that should feel like a button (e.g. next/link). */
export function buttonClassName(variant: Props["variant"]) {
  return [styles.button, styles[variant]].join(" ");
}
