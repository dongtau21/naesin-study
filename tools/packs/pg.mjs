// node pg.mjs <pdf> <from> <to> <out>
import * as mupdf from "mupdf";
import fs from "fs";
const [, , pdf, from, to, out] = process.argv;
const doc = mupdf.Document.openDocument(fs.readFileSync(pdf), "application/pdf");
let s = "";
for (let i = +from; i <= Math.min(+to, doc.countPages()); i++) s += `\n===== p${i} =====\n` + doc.loadPage(i - 1).toStructuredText().asText();
fs.writeFileSync(out, s);
console.log("pages", doc.countPages(), "chars", s.length);
