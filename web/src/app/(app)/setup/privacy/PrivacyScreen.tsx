"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import { goForward } from "@/lib/nav";
import { ackPrivacy, SAVE_FAILED } from "@/lib/setupClient";
import styles from "../setup.module.css";

export function PrivacyScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sending = useRef(false);

  async function next() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailed(false);
    const { ok } = await ackPrivacy();
    if (ok) {
      goForward(router, "/setup/group");
      return;
    }
    sending.current = false;
    setBusy(false);
    setFailed(true);
  }

  return (
    <SetupFrame
      step="privacy"
      title={
        <>
          시작하기 전에
          <br />
          알아두세요
        </>
      }
      action={{ label: "확인했어요", onClick: next, busy }}
    >
      <p className={styles.lead}>이 앱은 친구 5명이 같이 쓰는 개인 프로젝트예요.</p>
      <ul className={styles.notice}>
        <li>
          올린 사진·파일은 <b>내 Gemini 키</b>로 구글 AI가 읽어요. 무료 키는 입력 내용이 구글 서비스 개선에 쓰일 수 있어요. 이름·전화번호 같은 개인정보가 찍힌 사진은 올리지 마세요.
        </li>
        <li>
          <b>그룹에 공유되는 것</b>: 교과서 PDF, 기출·범위표·시험 공지, 교과서·기출로 AI가 만든 문제와 카드. 내 필기로 만든 문제·오답·점수·대화는 나만 봐요.
        </li>
        <li>
          <b>친구에게 보이는 것</b>: 연속일, 오늘 공부했는지.
        </li>
        <li>
          관리자 화면에는 가입자 목록과 &quot;이상한 문제&quot; 신고만 나와요. 다만 관리자(만든 사람)는 서버를 관리해서 <b>기술적으로는 기록에 접근할 수 있어요.</b> 고장 복구 말고는 열어보지 않기로 약속해요. 백업은 암호화해서 보관해요.
        </li>
        <li>AI 키는 암호화해서 저장하고 다시 보여주지 않아요. 걱정되면 구글에서 키를 지우고 새로 연결하면 돼요.</li>
        <li>탈퇴하면 내 기록·사진·키가 전부 지워져요.</li>
      </ul>
      {failed && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </SetupFrame>
  );
}
