/**
 * A short office typeset as the PDF button does it, to see what a setting does on paper.
 *
 *   npm run -s pdf:sample -- '{"paperSize":"A5","runningHeader":true}'
 *
 * Writes build-cache/sample.pdf and its first pages as build-cache/sample-1.png …
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { buildLatexDocument } from '@/lib/latex/renderer';
import { renderPdf } from '@/lib/latex/process';

const psalm = 'O Lord, hear my v<b>o</b>ice when I c<b>a</b>ll; *\nhave m<b>e</b>rcy and <b>a</b>nswer.';
const blocks = [
  { id: 'a', type: 'heading', content: 'Vespers' },
  { id: 'b', type: 'subheading', content: 'Wednesday of the First Week' },
  { id: 'c', type: 'rubric', content: 'All stand.' },
  { id: 'd', type: 'antiphon', content: 'Fiat pax in virtúte tua.', gabcScore: 'name: Fiat pax;\nannotation: 1a2;\n%%\n(c4) Fi(f)at(g) pax(h) in(h) vir(g)tú(h)te(g) tu(f)a.(f) (::)' },
  { id: 'e', type: 'psalm', content: Array(14).fill(psalm).join('\n\n') },
  { id: 'f', type: 'psalm', content: Array(6).fill(psalm).join('\n\n'), second: { content: Array(6).fill('Exáudi, Dómine, vocem meam, *\nmiserére mei.').join('\n\n'), lang: 'la', layout: 'side-by-side', first: false } },
  { id: 'g', type: 'text', content: Array(12).fill('Let us pray for the whole Church, that she may be one.').join(' ') },
];
const { texContent, gabcFiles, imageFiles } = buildLatexDocument(blocks, JSON.parse(process.argv[2] || '{}'));
const pdf = await renderPdf({ texContent, auxFiles: gabcFiles, binaryFiles: imageFiles });
fs.mkdirSync('build-cache', { recursive: true });
for (const f of fs.readdirSync('build-cache')) if (/^sample-\d+\.png$/.test(f)) fs.rmSync(`build-cache/${f}`);
fs.writeFileSync('build-cache/sample.pdf', pdf);
execFileSync('pdftoppm', ['-r', '70', '-l', '4', '-png', 'build-cache/sample.pdf', 'build-cache/sample']);
console.log(fs.readdirSync('build-cache').filter(f => /^sample[-.]/.test(f)).map(f => `build-cache/${f}`).join('\n'));
