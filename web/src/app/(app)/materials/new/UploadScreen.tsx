"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SetupFrame } from "@/components/SetupFrame";
import { checkFiles, KIND_META, MATERIAL_KINDS, object, type MaterialKind } from "@/lib/materials";
import { parsePageRange } from "@/lib/reading";
import { SUBJECTS, type SubjectId } from "@/lib/setup";
import { uploadMaterial } from "@/lib/uploadClient";
import styles from "../../setup/setup.module.css";
import own from "./upload.module.css";

type Step = "kind" | "subject" | "files";

function defaultTitle(kind: MaterialKind, subject: SubjectId | null) {
  const name = SUBJECTS.find((s) => s.id === subject)?.name;
  const label = KIND_META[kind].label;
  if (kind === "notes") {
    const d = new Date();
    return `${name ? `${name} ` : ""}${d.getMonth() + 1}/${d.getDate()} 필기`;
  }
  return name ? `${name} ${label}` : label;
}

/** Upload one material: what it is → which subject (and pages to read) → pick files → upload. */
export function UploadScreen({ ranges }: { ranges: Partial<Record<SubjectId, string>> }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("kind");
  const [kind, setKind] = useState<MaterialKind | null>(null);
  const [subject, setSubject] = useState<SubjectId | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [cutting, setCutting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  const meta = kind ? KIND_META[kind] : null;
  const check = kind && files.length ? checkFiles(kind, files) : null;
  const isPdf = check?.ok && check.mode === "pdf";
  const rangeOk = !from && !to ? true : Number(from) >= 1 && Number(to) >= Number(from);

  function pickSubject(id: SubjectId) {
    setSubject(id);
    const r = parsePageRange(ranges[id] ?? "");
    setFrom(r ? String(r.from) : "");
    setTo(r ? String(r.to) : "");
  }

  async function upload() {
    if (!kind || !check?.ok || sending.current) return;
    sending.current = true;
    setError(null);
    setProgress(0);
    const res = await uploadMaterial({
      kind,
      subject,
      title: defaultTitle(kind, subject),
      files,
      range: isPdf && from && to ? { from: Number(from), to: Number(to) } : null,
      onProgress: setProgress,
      onStage: (stage) => setCutting(stage === "cutting"),
    });
    setCutting(false);
    if (res.ok) {
      router.refresh(); // the library and home must show the new material
      router.replace(`/materials/${res.id}`);
      return;
    }
    sending.current = false;
    setProgress(null);
    setError(res.message);
  }

  if (step === "kind") {
    return (
      <SetupFrame
        progress={33}
        title={
          <>
            무엇을
            <br />
            올릴까요?
          </>
        }
        action={{ label: "다음", onClick: () => setStep(meta?.needsSubject ? "subject" : "files"), disabled: !kind }}
      >
        <div className={own.kinds} role="group" aria-label="자료 종류">
          {MATERIAL_KINDS.map((k) => (
            <button key={k} type="button" className={own.kind} aria-pressed={kind === k} onClick={() => setKind(k)}>
              <b>{KIND_META[k].label}</b>
              <span>{KIND_META[k].hint}</span>
            </button>
          ))}
        </div>
      </SetupFrame>
    );
  }

  if (step === "subject" && meta) {
    const pdfCapable = meta.accepts !== "photos";
    return (
      <SetupFrame
        progress={66}
        title={
          <>
            어떤 과목
            <br />
            자료예요?
          </>
        }
        onBack={() => setStep("kind")}
        action={{ label: "다음", onClick: () => setStep("files"), disabled: !subject || !rangeOk }}
      >
        <div className={own.subjects} role="group" aria-label="과목">
          {SUBJECTS.map((s) => (
            <button key={s.id} type="button" className={own.subject} aria-pressed={subject === s.id} onClick={() => pickSubject(s.id)}>
              <i style={{ background: s.color }} aria-hidden="true" />
              {s.name}
            </button>
          ))}
        </div>
        {pdfCapable && subject && (
          <div className={own.range}>
            <p className={styles.label}>PDF라면 시험 범위 쪽만 읽어요 (모르면 비워두기)</p>
            <div className={own.rangeRow}>
              <input aria-label="시작 쪽" className={styles.input} inputMode="numeric" type="number" min={1} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="시작" />
              <span>~</span>
              <input aria-label="끝 쪽" className={styles.input} inputMode="numeric" type="number" min={1} value={to} onChange={(e) => setTo(e.target.value)} placeholder="끝" />
              <span>쪽</span>
            </div>
            {!rangeOk && <p className={`${styles.message} ${styles.error}`}>끝 쪽은 시작 쪽보다 커야 해요.</p>}
          </div>
        )}
      </SetupFrame>
    );
  }

  const accept = meta?.accepts === "pdf" ? "application/pdf" : meta?.accepts === "photos" ? "image/*" : "application/pdf,image/*";
  return (
    <SetupFrame
      progress={progress ?? 90}
      title={
        <>
          {object(meta ? KIND_META[kind!].label : "파일")}
          <br />
          골라 주세요
        </>
      }
      onBack={() => {
        if (progress === null) setStep(meta?.needsSubject ? "subject" : "kind");
      }}
      action={{ label: cutting ? "PDF 자르는 중…" : progress !== null ? `올리는 중 ${progress}%` : "올리기", onClick: upload, disabled: !check?.ok, busy: progress !== null }}
    >
      <div className={own.pickers}>
        {meta?.accepts !== "pdf" && (
          <label className={own.picker}>
            사진 찍기
            <input type="file" accept="image/*" capture="environment" multiple aria-label="사진 찍기" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          </label>
        )}
        <label className={own.picker}>
          {meta?.accepts === "pdf" ? "PDF 고르기" : "앨범·파일에서 고르기"}
          <input type="file" accept={accept} multiple={meta?.accepts !== "pdf"} aria-label="파일 고르기" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        </label>
      </div>
      {files.length > 0 && check?.ok && (
        <p className={styles.lead}>
          {check.mode === "pdf" ? files[0].name : `사진 ${files.length}장`}
          {check.mode === "pdf" && files[0].size > 50 * 1024 * 1024 && (
            <>
              <br />
              <span className={own.hint}>큰 PDF라 {from && to ? "시험 범위 쪽만" : "여러 조각으로"} 잘라서 올려요. 화면을 켜 두세요.</span>
            </>
          )}
        </p>
      )}
      {check && !check.ok && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {check.message}
        </p>
      )}
      {error && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      )}
    </SetupFrame>
  );
}
