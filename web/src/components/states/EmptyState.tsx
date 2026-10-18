import Link from "next/link";
import { Art, type ArtName } from "@/components/Art";
import { Button, buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import styles from "./states.module.css";

type Action = { label: string; href?: string; back?: boolean; onClick?: () => void };

export function EmptyState({ title, body, action, art }: { title: string; body?: string; action?: Action; art?: ArtName }) {
  return (
    <section className={styles.state}>
      <div className={styles.text}>
        {art && <Art name={art} className={styles.art} />}
        <h1 className={styles.title}>{title}</h1>
        {body && <p className={styles.body}>{body}</p>}
      </div>
      {action && (
        <div className={styles.action}>
          {action.href && action.back ? (
            <Link href={action.href} transitionTypes={["nav-back"]} className={buttonClassName("primary")}>
              {action.label}
            </Link>
          ) : action.href ? (
            <PushLink href={action.href} className={buttonClassName("primary")}>
              {action.label}
            </PushLink>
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
