"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import type { PackLine } from "@/lib/packs";
import { playCorrect, playWrong } from "@/lib/sound";
import lesson from "../../lesson/[id]/lesson.module.css";
import styles from "./pack.module.css";

// 암기 드릴: made from the pack's own lines, so every sentence is drilled — 직접 쓰기, 순서 배열, 단어 배열 영작, 해석 보고 영어로.

export type DrillScore = { n: number; ok: number };

/** Same text, ignoring case, spacing, quotes and end punctuation (what a teacher would still mark right). */
export function same(a: string, b: string) {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[“”"‘’'`]/g, "'")
      .replace(/[.,!?;:—–-]/g, " ")
      .replace(/\s+/g, "")
      .trim();
  // 띄어쓰기는 채점하지 않는다 ("냉전 체제" = "냉전체제")
  return norm(a) === norm(b);
}

/** A shuffle that is the same on the server and the phone (no Math.random while rendering), never the original order. */
export function shuffled<T>(items: T[], seed: number): T[] {
  if (items.length < 2) return items;
  let x = (seed * 9301 + 49297) % 233280 || 1;
  const rand = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    if (a.some((v, i) => v !== items[i])) return a;
  }
  return [...items.slice(1), items[0]];
}

const blanksOf = (cloze: string) => [...cloze.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
/** Real sentences only (not one-word headings). */
export const drillable = (l: PackLine) => l.text.split(/\s+/).length >= 4 && l.text !== l.heading;

function Done({ title, score, onDone }: { title: string; score: DrillScore; onDone: () => void }) {
  return (
    <>
      <main className={lesson.body}>
        <p className={lesson.kind}>
          <span>{title}</span>
        </p>
        <h1 className={lesson.prompt}>
          {score.ok}/{score.n} 맞혔어요
        </h1>
        <p className={styles.sub}>틀린 문장은 회독 때 맨 앞에 나와요.</p>
      </main>
      <footer className={lesson.footer}>
        <Button variant="primary" onClick={onDone}>
          다음 단계로
        </Button>
      </footer>
    </>
  );
}

/** 빈칸 직접 쓰기: every line, type each blank; wrong blanks show the answer and mark the line. */
export function TypeCloze({ lines, onMiss, onDone }: { lines: PackLine[]; onMiss: (line: number) => void; onDone: (s: DrillScore) => void }) {
  const items = lines.map((l, i) => ({ l, i })).filter(({ l }) => blanksOf(l.cloze).length > 0);
  const [k, setK] = useState(0);
  const [vals, setVals] = useState<string[]>([]);
  const [checked, setChecked] = useState<boolean[] | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const item = items[k];
  if (!item) return <Done title="4 · 빈칸 직접 쓰기" score={score} onDone={() => onDone(score)} />;
  const answers = blanksOf(item.l.cloze);
  const parts = item.l.cloze.split(/(\[\[[^\]]+\]\])/).filter(Boolean);

  function check() {
    const res = answers.map((a, j) => same(vals[j] ?? "", a));
    const ok = res.every(Boolean);
    setChecked(res);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    if (ok) playCorrect();
    else {
      playWrong();
      onMiss(item.i);
    }
  }
  function next() {
    setK((n) => n + 1);
    setVals([]);
    setChecked(null);
  }

  let b = -1;
  return (
    <>
      <main className={lesson.body} key={k}>
        <p className={lesson.kind}>
          <span>4 · 빈칸 직접 쓰기</span>
          <span className={lesson.chip}>
            {k + 1}/{items.length}
          </span>
        </p>
        <p className={styles.meaning}>{item.l.meaning}</p>
        <p className={styles.typeLine}>
          {parts.map((p, i) => {
            if (!p.startsWith("[[")) return <span key={i}>{p}</span>;
            b++;
            const j = b;
            const ans = answers[j];
            return (
              <span key={i} className={styles.typeSlot}>
                <input
                  className={styles.typeInput}
                  data-state={checked ? (checked[j] ? "right" : "wrong") : undefined}
                  style={{ width: `${Math.max(3, ans.length + 1)}ch` }}
                  value={vals[j] ?? ""}
                  onChange={(e) => setVals((v) => Object.assign([...v], { [j]: e.target.value }))}
                  disabled={!!checked}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={`빈칸 ${j + 1}`}
                  autoFocus={j === 0}
                  onKeyDown={(e) => e.key === "Enter" && !checked && check()}
                />
                {checked && !checked[j] && <small className={styles.fix}>{ans}</small>}
              </span>
            );
          })}
        </p>
      </main>
      <footer className={lesson.footer}>
        {checked ? (
          <Button variant="primary" onClick={next}>
            {checked.every(Boolean) ? "정답! 다음" : "다음"}
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={check}>
              확인
            </Button>
            <button type="button" className={lesson.skip} onClick={check}>
              모르겠어요, 답 볼래요
            </button>
          </>
        )}
      </footer>
    </>
  );
}

/** Tap tiles in order (sentences of a paragraph, or words of a sentence). */
function TileOrder({ tiles, picked, onPick, onUnpick, disabled, wordMode }: { tiles: string[]; picked: number[]; onPick: (i: number) => void; onUnpick: (i: number) => void; disabled: boolean; wordMode?: boolean }) {
  return (
    <>
      <div className={wordMode ? styles.answerWords : styles.answerSentences} aria-label="고른 순서">
        {picked.length === 0 && <span className={styles.sub}>아래에서 순서대로 눌러요</span>}
        {picked.map((i, k) => (
          <button key={`${i}-${k}`} type="button" className={wordMode ? styles.wordTile : styles.sentenceTile} disabled={disabled} onClick={() => onUnpick(k)}>
            {!wordMode && <b>{k + 1}</b>}
            {tiles[i]}
          </button>
        ))}
      </div>
      <div className={wordMode ? styles.poolWords : styles.poolSentences}>
        {tiles.map((t, i) =>
          picked.includes(i) ? null : (
            <button key={i} type="button" className={wordMode ? styles.wordTile : styles.sentenceTile} disabled={disabled} onClick={() => onPick(i)}>
              {t}
            </button>
          ),
        )}
      </div>
    </>
  );
}

/** 순서 배열: consecutive sentences (4 at a time) shuffled; put them back in order. */
export function OrderDrill({ lines, onMiss, onDone }: { lines: PackLine[]; onMiss: (line: number) => void; onDone: (s: DrillScore) => void }) {
  const real = lines.map((l, i) => ({ l, i })).filter(({ l }) => drillable(l));
  const groups: (typeof real)[] = [];
  for (let i = 0; i < real.length; i += 4) if (real.slice(i, i + 4).length >= 3) groups.push(real.slice(i, i + 4));
  const [g, setG] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const group = groups[g];
  if (!group) return <Done title="4 · 순서 배열" score={score} onDone={() => onDone(score)} />;
  const order = shuffled(group.map((_, k) => k), g + group.length * 7);
  const tiles = order.map((k) => group[k].l.text);

  function check() {
    const ok = picked.every((p, k) => order[p] === k);
    setResult(ok);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    if (ok) playCorrect();
    else {
      playWrong();
      group.forEach((x) => onMiss(x.i));
    }
  }

  return (
    <>
      <main className={lesson.body} key={g}>
        <p className={lesson.kind}>
          <span>4 · 순서 배열</span>
          <span className={lesson.chip}>
            {g + 1}/{groups.length}
          </span>
        </p>
        <h1 className={lesson.prompt}>본문 순서대로 문장을 놓아요</h1>
        <TileOrder tiles={tiles} picked={picked} onPick={(i) => setPicked((p) => [...p, i])} onUnpick={(k) => setPicked((p) => p.filter((_, x) => x !== k))} disabled={result !== null} />
        {result === false && (
          <div className={styles.card}>
            <b className={styles.cardTitle}>바른 순서</b>
            <ol className={styles.examples}>
              {group.map((x) => (
                <li key={x.i}>{x.l.text}</li>
              ))}
            </ol>
          </div>
        )}
      </main>
      <footer className={lesson.footer}>
        {result === null ? (
          <Button variant="primary" onClick={check} disabled={picked.length !== tiles.length}>
            확인
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setG((n) => n + 1);
              setPicked([]);
              setResult(null);
            }}
          >
            {result ? "정답! 다음" : "다음"}
          </Button>
        )}
      </footer>
    </>
  );
}

/** 단어 배열 영작: the Korean meaning + the sentence's words shuffled; tap them into the sentence. */
export function ScrambleDrill({ lines, onMiss, onDone }: { lines: PackLine[]; onMiss: (line: number) => void; onDone: (s: DrillScore) => void }) {
  const items = lines.map((l, i) => ({ l, i })).filter(({ l }) => drillable(l) && l.text.split(/\s+/).length <= 40);
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const item = items[k];
  if (!item) return <Done title="4 · 단어 배열 영작" score={score} onDone={() => onDone(score)} />;
  const words = item.l.text.split(/\s+/);
  const order = shuffled(words.map((_, x) => x), k * 31 + words.length);
  const tiles = order.map((x) => words[x]);

  function check() {
    const ok = same(picked.map((p) => tiles[p]).join(" "), item.l.text);
    setResult(ok);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    if (ok) playCorrect();
    else {
      playWrong();
      onMiss(item.i);
    }
  }

  return (
    <>
      <main className={lesson.body} key={k}>
        <p className={lesson.kind}>
          <span>4 · 단어 배열 영작</span>
          <span className={lesson.chip}>
            {k + 1}/{items.length}
          </span>
        </p>
        <h1 className={lesson.prompt}>{item.l.meaning}</h1>
        <TileOrder tiles={tiles} picked={picked} onPick={(i) => setPicked((p) => [...p, i])} onUnpick={(x) => setPicked((p) => p.filter((_, y) => y !== x))} disabled={result !== null} wordMode />
        {result === false && (
          <div className={styles.card}>
            <b className={styles.cardTitle}>정답</b>
            <p className={styles.text}>{item.l.text}</p>
          </div>
        )}
      </main>
      <footer className={lesson.footer}>
        {result === null ? (
          <Button variant="primary" onClick={check} disabled={picked.length !== tiles.length}>
            확인
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setK((n) => n + 1);
              setPicked([]);
              setResult(null);
            }}
          >
            {result ? "정답! 다음" : "다음"}
          </Button>
        )}
      </footer>
    </>
  );
}

/** 해석 보고 영어로: write the whole sentence from the Korean; words that are missing or wrong are shown. */
export function RestoreDrill({ lines, onMiss, onDone }: { lines: PackLine[]; onMiss: (line: number) => void; onDone: (s: DrillScore) => void }) {
  const items = lines.map((l, i) => ({ l, i })).filter(({ l }) => drillable(l));
  const [k, setK] = useState(0);
  const [text, setText] = useState("");
  const [diff, setDiff] = useState<{ w: string; ok: boolean }[] | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const item = items[k];
  if (!item) return <Done title="4 · 해석 보고 영어로" score={score} onDone={() => onDone(score)} />;

  function check() {
    const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
    const mine = text.split(/\s+/).map(norm).filter(Boolean);
    const d = item.l.text.split(/\s+/).map((w) => {
      const i = mine.indexOf(norm(w));
      if (i >= 0) mine.splice(i, 1);
      return { w, ok: i >= 0 };
    });
    const ok = same(text, item.l.text);
    setDiff(d);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    if (ok) playCorrect();
    else {
      playWrong();
      onMiss(item.i);
    }
  }

  return (
    <>
      <main className={lesson.body} key={k}>
        <p className={lesson.kind}>
          <span>4 · 해석 보고 영어로</span>
          <span className={lesson.chip}>
            {k + 1}/{items.length}
          </span>
        </p>
        <h1 className={lesson.prompt}>{item.l.meaning}</h1>
        <textarea className={lesson.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder="영어 문장을 통째로 써 봐" disabled={!!diff} autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="영어 문장" />
        {diff && (
          <div className={styles.card}>
            <b className={styles.cardTitle}>{diff.every((d) => d.ok) && same(text, item.l.text) ? "완벽해요!" : "빨간 단어가 빠졌거나 틀렸어요"}</b>
            <p className={styles.diff}>
              {diff.map((d, i) => (
                <span key={i} data-ok={d.ok || undefined}>
                  {d.w}{" "}
                </span>
              ))}
            </p>
          </div>
        )}
      </main>
      <footer className={lesson.footer}>
        {diff ? (
          <Button
            variant="primary"
            onClick={() => {
              setK((n) => n + 1);
              setText("");
              setDiff(null);
            }}
          >
            다음
          </Button>
        ) : (
          <>
            <Button variant="primary" onClick={check} disabled={!text.trim()}>
              확인
            </Button>
            <button type="button" className={lesson.skip} onClick={() => (setText(" "), check())}>
              모르겠어요, 답 볼래요
            </button>
          </>
        )}
      </footer>
    </>
  );
}
