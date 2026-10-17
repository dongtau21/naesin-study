import styles from "./LoadingDots.module.css";

export function LoadingDots() {
  return (
    <div role="status" aria-label="불러오는 중" className={styles.dots}>
      <i />
      <i />
      <i />
    </div>
  );
}
