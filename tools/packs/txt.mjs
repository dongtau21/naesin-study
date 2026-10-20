import * as mupdf from "mupdf";
import fs from "fs";
const [, , pdf, out] = process.argv;
const doc = mupdf.Document.openDocument(fs.readFileSync(pdf), "application/pdf");
const n = doc.countPages();
let s = "";
const sizes = [];
for (let i = 0; i < n; i++) {
  const t = doc.loadPage(i).toStructuredText().asText();
  sizes.push(t.replace(/\s/g, "").length);
  s += `\n===== p${i + 1} =====\n` + t;
}
fs.writeFileSync(out, s);
console.log(pdf.split("/").pop().slice(0, 40), "pages", n, "chars/page:", sizes.join(","));
