import Link from "next/link";
import { Button, buttonClassName } from "@/components/Button";
import styles from "./states.module.css";

type Action = { label: string; href?: string; onClick?: () => void };

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: Action }) {
  return (
    <section className={styles.state}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {body && <p className={styles.body}>{body}</p>}
      </div>
      {action && (
        <div className={styles.action}>
          {action.href ? (
            <Link href={action.href} transitionTypes={["nav-forward"]} className={buttonClassName("primary")}>
              {action.label}
            </Link>
          ) : (
            <Button variant="primary" onClick={action.onClick}>
              {action.label}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
