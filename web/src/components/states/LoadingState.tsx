"use client";

import { useEffect, useState } from "react";
import { LoadingDots } from "@/components/LoadingDots";
import styles from "./states.module.css";

/** Shows the three dots only if loading takes longer than 0.4s, so fast loads don't flash. */
export function LoadingState() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 400);
    return () => clearTimeout(timer);
  }, []);

  return <div className={styles.loading}>{visible && <LoadingDots />}</div>;
}
