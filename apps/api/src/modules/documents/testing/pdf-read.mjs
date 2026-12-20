// Test helper: reads a PDF from stdin with pdfjs (an ES module, which the Jest runtime cannot import) and prints
// JSON: { info, pages: [{ width, height, items: [{ str, x, y }] }] }.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const doc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.concat(chunks)), verbosity: 0 }).promise;
const meta = await doc.getMetadata();
const pages = [];
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  const [, , width, height] = page.view;
  const text = await page.getTextContent();
  pages.push({
    width,
    height,
    items: text.items.filter((t) => t.str.trim() !== '').map((t) => ({ str: t.str, x: t.transform[4], y: t.transform[5] })),
  });
}
process.stdout.write(JSON.stringify({ info: meta.info, pages }));
