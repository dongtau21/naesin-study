"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MascotSays } from "@/components/Mascot";
import { SetupFrame } from "@/components/SetupFrame";
import { schoolLine } from "@/components/TopBar";
import { goBack, goForward } from "@/lib/nav";
import { groupKey, parsePrefs, savePrefs } from "@/lib/prefs";
import { SCHOOL_MAX, saveSchool, type Grade } from "@/lib/profile";
import { SAVE_FAILED } from "@/lib/setupClient";
import { createBrowserSupabase } from "@/lib/supabase/client";
import styles from "../setup.module.css";
import own from "./group.module.css";

const GRADES: Grade[] = [1, 2, 3];

/**
 * "경성고 2학년이 맞나요?" — the people in your school/grade and what you'll share with them.
 * Wrong school → fix it right here (the list updates); right → remember it and go on.
 */
export function GroupScreen({
  school,
  grade,
  prefs: rawPrefs,
  members,
  shared,
  edit = false,
}: {
  school: string | null;
  grade: Grade | null;
  prefs: unknown;
  /** null = couldn't be read */
  members: string[] | null;
  shared: number;
  edit?: boolean;
}) {
  const router = useRouter();
  const [fixing, setFixing] = useState(false);
  const [draftSchool, setDraftSchool] = useState(school ?? "");
  const [draftGrade, setDraftGrade] = useState<Grade | null>(grade);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);
  const line = schoolLine(school, grade);

  async function confirm() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const { ok } = await savePrefs(createBrowserSupabase(), { ...parsePrefs(rawPrefs), group: groupKey(school, grade) });
    if (ok) {
      router.refresh();
      if (edit) goBack(router);
      else goForward(router, "/setup/key");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
  }

  async function fix() {
    if (sending.current || !draftSchool.trim() || !draftGrade) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const { ok } = await saveSchool(createBrowserSupabase(), { school: draftSchool, grade: draftGrade });
    sending.current = false;
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    setFixing(false);
    router.refresh(); // the server sends the new group's people
  }

  if (fixing) {
    return (
      <SetupFrame
        step="group"
        onBack={() => setFixing(false)}
        title="학교를 고쳐요"
        action={{ label: "이걸로 바꾸기", onClick: fix, busy, disabled: !draftSchool.trim() || !draftGrade }}
      >
        <label className={own.label} htmlFor="school">
          학교
        </label>
        <input
          id="school"
          className={own.input}
          value={draftSchool}
          onChange={(e) => setDraftSchool(e.target.value)}
          autoComplete="off"
          maxLength={SCHOOL_MAX}
          enterKeyHint="done"
        />
        <div className={own.grades} role="group" aria-label="학년">
          {GRADES.map((g) => (
            <button key={g} type="button" className={own.grade} aria-pressed={draftGrade === g} onClick={() => setDraftGrade(g)}>
              {g}학년
            </button>
          ))}
        </div>
        {failed && (
          <p className={`${styles.message} ${styles.error}`} role="alert">
            {SAVE_FAILED}
          </p>
        )}
      </SetupFrame>
    );
  }

  const first = members !== null && members.length === 0;
  return (
    <SetupFrame
      step="group"
      title={
        <>
          {line}
          <br />
          맞죠?
        </>
      }
      action={{ label: "맞아요, 같이 할게요", onClick: confirm, busy }}
      secondary={
        <button type="button" className={own.fix} onClick={() => setFixing(true)}>
          학교를 잘못 썼어요
        </button>
      }
    >
      <p className={styles.lead}>가입할 때 적은 학교·학년이에요. 같은 학교·학년 친구들과 자료를 같이 써요.</p>
      <MascotSays mood={first ? "wow" : "happy"}>{first ? "1등으로 왔네! 친구들 오면 같이 하자~" : "같은 학교 친구들이랑 같이 하자!"}</MascotSays>
      {members === null ? (
        <p className={styles.lead}>친구 목록을 불러오지 못했어요. 그래도 계속할 수 있어요.</p>
      ) : first ? (
        <p className={styles.lead}>{line}은 네가 처음이에요. 교과서·기출을 올리면 나중에 오는 친구들도 바로 같이 써요.</p>
      ) : (
        <>
          <p className={styles.lead}>
            함께하는 친구 <b>{members.length}명</b>
            {shared > 0 && <> · 같이 쓰는 자료 <b>{shared}개</b></>}
          </p>
          <ul className={own.members}>
            {members.map((name, i) => (
              <li key={`${name}-${i}`}>
                <span aria-hidden="true">{name.slice(0, 1)}</span>
                {name}
              </li>
            ))}
          </ul>
        </>
      )}
      <ul className={own.rules}>
        <li>
          <b>같이 써요</b> 교과서·기출·범위표, 그걸로 AI가 만든 문제와 카드
        </li>
        <li>
          <b>나만 봐요</b> 내 필기로 만든 문제, 오답, 점수, AI 선생님 대화
        </li>
      </ul>
      {failed && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </SetupFrame>
  );
}
