"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import type { PackLine } from "@/lib/packs";
import { playCorrect, playWrong } from "@/lib/sound";
import lesson from "../../lesson/[id]/lesson.module.css";
import { drillable, same, shuffled, type DrillScore } from "./Drills";
import styles from "./pack.module.css";

const blanksOf = (cloze: string) => [...cloze.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);

/** 문단: consecutive real sentences, cut at each heading and every 3 sentences. */
export function paragraphs(lines: PackLine[]): PackLine[][] {
  const out: PackLine[][] = [];
  let cur: PackLine[] = [];
  for (const l of lines) {
    if (!drillable(l)) continue;
    if ((l.heading && cur.length) || cur.length >= 3) {
      out.push(cur);
      cur = [];
    }
    cur.push(l);
  }
  if (cur.length) out.push(cur);
  return out;
}

const LEVEL_NAME = ["", "1단계 · 핵심어 빈칸", "2단계 · 3단어마다 빈칸", "3단계 · 2단어마다 빈칸", "4단계 · 첫 글자만 보고", "5단계 · 백지에 통째로"];
const bare = (w: string) => w.replace(/[^A-Za-z0-9']/g, "");

/** Which words of a paragraph are hidden at each level (key words first, then more and more). */
function hiddenWords(par: PackLine[], level: number): { w: string; hide: boolean }[] {
  const keys = new Set(par.flatMap((l) => blanksOf(l.cloze).flatMap((b) => b.split(/\s+/))).map((w) => bare(w).toLowerCase()));
  const words = par.map((l) => l.text).join(" ").split(/\s+/);
  return words.map((w, i) => {
    const b = bare(w);
    if (!b) return { w, hide: false };
    const key = keys.has(b.toLowerCase());
    const hide = level === 1 ? key : level === 2 ? key || i % 3 === 1 : level === 3 ? key || i % 2 === 1 : level === 4;
    return { w, hide };
  });
}

function Finish({ title, score, onDone }: { title: string; score: DrillScore; onDone: () => void }) {
  return (
    <>
      <main className={lesson.body}>
        <p className={lesson.kind}>
          <span>{title}</span>
        </p>
        <h1 className={lesson.prompt}>
          {score.ok}/{score.n} 통과
        </h1>
        <p className={styles.sub}>못 외운 문단의 문장은 회독 때 맨 앞에 나와요.</p>
      </main>
      <footer className={lesson.footer}>
        <Button variant="primary" onClick={onDone}>
          다음 단계로
        </Button>
      </footer>
    </>
  );
}

/** 본문암기 5단계 (원 기획): each paragraph, from key-word blanks to writing all of it from a blank page. */
export function MemorizeDrill({ lines, onMiss, onDone }: { lines: PackLine[]; onMiss: (line: number) => void; onDone: (s: DrillScore) => void }) {
  const pars = paragraphs(lines);
  const [p, setP] = useState(0);
  const [level, setLevel] = useState(1);
  const [vals, setVals] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<boolean[] | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const par = pars[p];
  if (!par) return <Finish title="4 · 본문암기 5단계" score={score} onDone={() => onDone(score)} />;
  const words = hiddenWords(par, level);
  const hiddenIdx = words.map((x, i) => (x.hide ? i : -1)).filter((i) => i >= 0);

  function check() {
    let res: boolean[];
    if (level === 5) {
      const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
      const mine = text.split(/\s+/).map(norm).filter(Boolean);
      res = words.map((x) => {
        const k = mine.indexOf(norm(x.w));
        if (k >= 0) mine.splice(k, 1);
        return k >= 0;
      });
    } else res = hiddenIdx.map((i, j) => same(vals[j] ?? "", bare(words[i].w)));
    const ok = res.filter(Boolean).length >= res.length * (level === 5 ? 0.9 : 1);
    setChecked(res);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }));
    if (ok) playCorrect();
    else {
      playWrong();
      par.forEach((l) => onMiss(lines.indexOf(l)));
    }
  }
  function advance() {
    setVals([]);
    setText("");
    setChecked(null);
    if (level < 5) setLevel((l) => l + 1);
    else {
      setLevel(1);
      setP((n) => n + 1);
    }
  }

  let j = -1;
  return (
    <>
      <main className={lesson.body} key={`${p}-${level}`}>
        <p className={lesson.kind}>
          <span>4 · 본문암기 {LEVEL_NAME[level]}</span>
          <span className={lesson.chip}>
            문단 {p + 1}/{pars.length}
          </span>
        </p>
        <p className={styles.meaning}>{par.map((l) => l.meaning).join(" ")}</p>
        {level < 5 ? (
          <p className={styles.typeLine}>
            {words.map((x, i) => {
              if (!x.hide) return <span key={i}>{x.w} </span>;
              j++;
              const k = j;
              const answer = bare(x.w);
              const at = x.w.indexOf(answer);
              return (
                <span key={i} className={styles.typeSlot}>
                  <span>
                    {x.w.slice(0, at)}
                    <input
                      className={styles.typeInput}
                      data-state={checked ? (checked[k] ? "right" : "wrong") : undefined}
                      style={{ width: `${Math.max(3, answer.length + 1)}ch` }}
                      placeholder={level === 4 ? answer[0] : ""}
                      value={vals[k] ?? ""}
                      onChange={(e) => setVals((v) => Object.assign([...v], { [k]: e.target.value }))}
                      disabled={!!checked}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-label={`빈칸 ${k + 1}`}
                    />
                    {x.w.slice(at + answer.length)}{" "}
                  </span>
                  {checked && !checked[k] && <small className={styles.fix}>{answer}</small>}
                </span>
              );
            })}
          </p>
        ) : (
          <>
            <textarea className={lesson.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder="해석만 보고 문단 전체를 영어로 써 봐" disabled={!!checked} autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="문단 전체" />
            {checked && (
              <p className={styles.diff}>
                {words.map((x, i) => (
                  <span key={i} data-ok={checked[i] || undefined}>
                    {x.w}{" "}
                  </span>
                ))}
              </p>
            )}
          </>
        )}
      </main>
      <footer className={lesson.footer}>
        {checked ? (
          <Button variant="primary" onClick={advance}>
            {level < 5 ? `${level + 1}단계로` : "다음 문단"}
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

/** 단어 철자: the meaning → type the English word or phrase. */
export function VocabDrill({ keys, onDone }: { keys: { term: string; meaning: string }[]; onDone: (s: DrillScore) => void }) {
  const items = keys.filter((k) => /^[A-Za-z][A-Za-z\s'.-]*$/.test(k.term));
  const order = shuffled(items.map((_, i) => i), items.length);
  const [k, setK] = useState(0);
  const [val, setVal] = useState("");
  const [ok, setOk] = useState<boolean | null>(null);
  const [score, setScore] = useState<DrillScore>({ n: 0, ok: 0 });
  const item = items[order[k]];
  if (!item) return <Finish title="4 · 단어 철자 쓰기" score={score} onDone={() => onDone(score)} />;
  function check() {
    const right = same(val, item.term);
    setOk(right);
    setScore((s) => ({ n: s.n + 1, ok: s.ok + (right ? 1 : 0) }));
    if (right) playCorrect();
    else playWrong();
  }
  return (
    <>
      <main className={lesson.body} key={k}>
        <p className={lesson.kind}>
          <span>4 · 단어 철자 쓰기</span>
          <span className={lesson.chip}>
            {k + 1}/{items.length}
          </span>
        </p>
        <h1 className={lesson.prompt}>{item.meaning}</h1>
        <input
          className={styles.vocabInput}
          data-state={ok === null ? undefined : ok ? "right" : "wrong"}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          disabled={ok !== null}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="영어로"
          onKeyDown={(e) => e.key === "Enter" && ok === null && val.trim() && check()}
        />
        {ok === false && <p className={styles.fix}>정답: {item.term}</p>}
      </main>
      <footer className={lesson.footer}>
        {ok === null ? (
          <Button variant="primary" onClick={check} disabled={!val.trim()}>
            확인
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setK((n) => n + 1);
              setVal("");
              setOk(null);
            }}
          >
            다음
          </Button>
        )}
      </footer>
    </>
  );
}
