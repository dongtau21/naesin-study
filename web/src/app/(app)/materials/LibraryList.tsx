import { buttonClassName } from "@/components/Button";
import { PushLink } from "@/components/PushLink";
import { EmptyState } from "@/components/states/EmptyState";
import { KIND_META, statusLabel } from "@/lib/materials";
import type { MaterialRow } from "@/lib/server/materials";
import styles from "./library.module.css";

export function LibraryList({ rows }: { rows: MaterialRow[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="아직 올린 자료가 없어요"
        body="교과서·필기·기출을 올리면 AI가 읽고 개념을 정리해요."
        action={{ label: "자료 올리기", href: "/materials/new" }}
      />
    );
  }
  const mine = rows.filter((r) => r.mine);
  const group = rows.filter((r) => !r.mine);
  return (
    <div className={styles.lists}>
      <Section title="내 자료" rows={mine} />
      {group.length > 0 && <Section title="친구들이 올린 자료" rows={group} />}
      <div className={styles.action}>
        <PushLink href="/materials/new" className={buttonClassName("primary")}>
          자료 올리기
        </PushLink>
      </div>
    </div>
  );
}

function Section({ title, rows }: { title: string; rows: MaterialRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      <ul className={styles.list}>
        {rows.map((r) => (
          <li key={r.id}>
            <PushLink href={`/materials/${r.id}`} className={styles.row}>
              <span className={styles.name}>
                <b>{r.title}</b>
                <small>{KIND_META[r.kind].label}</small>
              </span>
              <span className={styles.status} data-status={r.status}>
                {statusLabel(r)}
              </span>
            </PushLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
