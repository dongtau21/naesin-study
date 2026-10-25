// 유니브클래스 「5등급제 인서울 대학 입결 총정리」(2026학년도 어디가 50% 컷 + 5등급 낙관·보수 환산) → web/content/admission/inseoul-2026.json
//   node tools/packs/txt.mjs materials-in/입시/univclass-5grade-inseoul.pdf <txt>
//   node tools/admission/make-inseoul.cjs <txt> web/content/admission/inseoul-2026.json
// PDF 원본은 materials-in(커밋 안 함). 표는 7줄 한 행: 대학·캠퍼스 / 모집단위 / 전형명 / 전형유형 / 9등급 50%컷 / 5등급 낙관 / 5등급 보수 — 긴 이름은 두세 줄로 나뉘어 나와서 숫자 4개를 기준으로 앞 글을 다시 나눈다.
const fs = require("fs");
const t = fs.readFileSync(process.argv[2], "utf8");
const parts = t.split(/===== p(\d+) =====/);
const NOISE = [/^\d+\s*\|\s*99$/, /^유니브클래스 2027 고입설명회$/, /^Copyright/, /^인서울대학전형별5등급환산입결총정리$/, /^5등급제인서울대학입결총정리$/, /^0$/, /^· /, /^(대학·캠퍼스|모집단위|전형명|전형유형|9등급 50%컷|5등급 낙관|5등급 보수|총정리표)$/, /^각대학에서는/, /^추가로포함한/, /^학생부(교과|종합)$/, /^[0-9]+$/, /^[0-9]+개대학$/];
let lines = [];
for (let i = 1; i < parts.length; i += 2) {
  if (Number(parts[i]) < 13) continue;
  lines.push(...parts[i + 1].split("\n").map((l) => l.trim()).filter(Boolean));
}
const num = (s) => /^\d(\.\d{1,2})?$/.test(s);
const KIND = { 학생부교과: "교과", 학생부종합: "종합" };
const UNIV = /대학교/;
const join = (a, b) => (/[A-Za-z&,]$/.test(a) || /^[A-Za-z(&]/.test(b) ? `${a} ${b}` : a + b);
const raw = [];
let prevEnd = -1;
for (let a = 0; a + 3 < lines.length; a++) {
  if (!(KIND[lines[a]] && num(lines[a + 1]) && num(lines[a + 2]) && num(lines[a + 3]))) continue;
  const seg = lines.slice(prevEnd + 1, a).filter((l) => !NOISE.some((re) => re.test(l)));
  prevEnd = a + 3;
  raw.push({ seg, k: KIND[lines[a]], g9: +lines[a + 1], o: +lines[a + 2], s: +lines[a + 3] });
  a += 3;
}
// 대학: 첫 줄 (+ 다음 줄이 캠퍼스 꼬리면 붙임)
for (const r of raw) {
  let i = 0;
  let u = r.seg[i++] ?? "";
  while (r.seg[i] && /^(자연과학캠퍼스|국제캠퍼스|글로벌캠퍼스|서울캠퍼스|인문캠퍼스|성의교정|고양바이오메디캠퍼스|·국제캠퍼스|신촌·국제캠퍼스)$/.test(r.seg[i])) u += r.seg[i++];
  r.u = u;
  r.rest = r.seg.slice(i);
}
// 전형명 후보 빈도 (대학별, 2줄짜리 행에서)
const freq = new Map();
for (const r of raw) if (r.rest.length === 2) freq.set(`${r.u}|${r.rest[1]}`, (freq.get(`${r.u}|${r.rest[1]}`) ?? 0) + 1);
const isTrack = (u, s) => (freq.get(`${u}|${s}`) ?? 0) >= 1;
const bad = [];
for (const r of raw) {
  const R = r.rest;
  if (R.length === 2) [r.d, r.t] = R;
  else if (R.length === 3) {
    if (isTrack(r.u, R[2])) [r.d, r.t] = [join(R[0], R[1]), R[2]];
    else if (isTrack(r.u, join(R[1], R[2]))) [r.d, r.t] = [R[0], join(R[1], R[2])];
    else [r.d, r.t] = [join(R[0], R[1]), R[2]];
  } else if (R.length === 4) {
    if (isTrack(r.u, R[3])) [r.d, r.t] = [join(join(R[0], R[1]), R[2]), R[3]];
    else [r.d, r.t] = [join(R[0], R[1]), join(R[2], R[3])];
  } else if (R.length === 1 && R[0].includes(" ")) {
    const at = R[0].lastIndexOf(" ");
    [r.d, r.t] = [R[0].slice(0, at), R[0].slice(at + 1)];
  } else bad.push(r);
}
const rows = raw.filter((r) => r.d).map(({ u, d, t, k, g9, o, s }) => ({ u, d, t, k, g9, o, s }));
const by = (k) => rows.filter((r) => r.k === k).length;
const univs = [...new Set(rows.map((r) => r.u))];
console.log("rows", rows.length, "교과", by("교과"), "종합", by("종합"), "대학", univs.length, "bad", bad.length);
if (bad.length) throw new Error("못 나눈 행 " + bad.length);
const out = { source: "대학어디가 2026학년도 입시결과(9등급 50% 컷) · 5등급 환산: 유니브클래스 「5등급제 인서울 대학 입결 총정리」(낙관 = 제도 비율, 보수 = 실제 고1 성적 분포 기준, 예측 참고치)", year: 2026, rows: rows.map((r) => [r.u, r.d, r.t, r.k, r.g9, r.o, r.s]) };
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log("wrote", out.rows.length);
