import type { Metadata } from "next";
import styles from "./privacy.module.css";

export const metadata: Metadata = { title: "개인정보처리방침 · 경성을 명문고로" };

/** Public (no login): Google's sign-in screen links here. Same promises as the in-app notice. */
export default function PrivacyPolicy() {
  return (
    <main className={styles.page}>
      <h1>개인정보처리방침</h1>
      <p className={styles.meta}>경성을 명문고로 · 2026년 10월 18일부터 적용</p>

      <p>경성을 명문고로(이하 &quot;앱&quot;)는 같은 학교 친구들이 함께 쓰는 비영리 개인 프로젝트예요. 앱은 아래처럼 정보를 다뤄요.</p>

      <h2>1. 받는 정보</h2>
      <ul>
        <li>구글 로그인: 이름, 이메일 주소 (계정 구분과 친구 승인에만 써요)</li>
        <li>직접 입력한 것: 학교, 학년, 시간표, 시험 날짜·과목, 공부 상태 설문</li>
        <li>올린 자료: 교과서·기출·필기 사진과 PDF, 그걸로 만든 문제와 카드</li>
        <li>공부 기록: 푼 문제와 정답 여부, 걸린 시간, 연속일</li>
        <li>내가 넣은 Gemini API 키 (암호화해서 저장하고 다시 보여주지 않아요)</li>
      </ul>

      <h2>2. 쓰는 곳</h2>
      <ul>
        <li>오늘 공부 계획, 문제, 복습 카드, 기록을 보여주는 데만 써요.</li>
        <li>광고, 판매, 외부 분석에는 쓰지 않아요.</li>
      </ul>

      <h2>3. 함께 보는 사람</h2>
      <ul>
        <li>같은 학교·학년 친구: 교과서·기출·범위표와 그걸로 만든 문제, 연속일과 오늘 공부했는지</li>
        <li>나만 봐요: 필기로 만든 문제, 오답, 점수, AI 선생님 대화</li>
        <li>관리자(만든 사람): 가입자 목록과 &quot;이상한 문제&quot; 신고. 서버를 관리해서 기술적으로는 기록에 접근할 수 있지만, 고장 복구 말고는 열어보지 않아요.</li>
      </ul>

      <h2>4. 맡기는 곳</h2>
      <ul>
        <li>Supabase: 계정·기록·파일 저장</li>
        <li>Vercel: 앱 실행</li>
        <li>Google Gemini: 올린 자료 읽기와 문제 만들기 (내 키로 호출해요. 무료 키는 입력 내용이 구글 서비스 개선에 쓰일 수 있어요)</li>
        <li>Groq · GitHub Models · NVIDIA · Cloudflare: 버디 대화, 문제 힌트, 일정 정리, 자료 글에서 문제 만들기 (앱의 공용 키로 호출해요. 사진과 PDF 파일은 보내지 않아요)</li>
        <li>OpenRouter 무료 모델: 교과서·문제집 글에서 개념 찾기와 문제 만들기에만 써요. 내가 쓴 글(대화·답)은 보내지 않아요</li>
      </ul>

      <h2>5. 보관과 삭제</h2>
      <ul>
        <li>탈퇴하면 내 기록·사진·키를 전부 지워요.</li>
        <li>지워 달라고 하거나 궁금한 게 있으면 관리자에게 말해 주세요.</li>
      </ul>

      <h2>6. 바뀔 때</h2>
      <p>이 방침이 바뀌면 앱에서 먼저 알려요.</p>
    </main>
  );
}
