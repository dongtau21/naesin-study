/**
 * 스트리밍으로 반쯤 온 JSON(`{"reply": "와아…! (그거`)에서 한 문자열 칸의 지금까지 글자.
 * 아직 그 칸이 안 왔으면 null. 끝이 반쪽 이스케이프(`\`, `\u12`)면 그 앞까지만.
 */
export function partialString(raw: string, field: string): string | null {
  const m = new RegExp(`"${field}"\\s*:\\s*"`).exec(raw);
  if (!m) return null;
  let out = "";
  for (let i = m.index + m[0].length; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') return out;
    if (c !== "\\") {
      out += c;
      continue;
    }
    const n = raw[i + 1];
    if (n === undefined) return out;
    if (n === "u") {
      const hex = raw.slice(i + 2, i + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
      continue;
    }
    out += ({ n: "\n", t: "\t", r: "", b: "", f: "" } as Record<string, string>)[n] ?? n;
    i++;
  }
  return out;
}

/** 스트리밍으로 오는 JSON 글자에서 한 칸(field)의 글자만, 바뀔 때만 알려 준다 (""는 처음부터 다시). */
export function fieldStream(field: string, onText: (soFar: string) => void) {
  let last = "";
  return (raw: string) => {
    const v = raw ? (partialString(raw, field) ?? "") : "";
    if (v === last) return;
    last = v;
    onText(v);
  };
}
