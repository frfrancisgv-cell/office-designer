/**
 * escLtx — the LaTeX escape pass.
 *
 * Two live bugs motivated these: a missing '_' rule, which killed the whole
 * PDF for any block containing an underscore ("Missing $ inserted"), and a
 * chained-.replace() implementation whose backslash rule ran first, so the
 * braces it introduced were escaped again by the later brace rules and
 * "a\b" came out as "a\textbackslash\{\}b".
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { buildLatexDocument } from './renderer';
import { escLtx } from './book-renderer';
import type { Block, OfficeSettings } from '@/lib/types';

test('chant translations follow the score and can be omitted without removing the score', () => {
  const settings: OfficeSettings = { paperSize: 'A4', baseFontSize: 12, fontFamily: 'serif', rubricColor: '#C00000', lineSpacing: 'normal' };
  for (const type of ['antiphon', 'invitatory-antiphon', 'hymn'] as const) {
    const block: Block = { id: type, type, content: 'Translation example', gabcScore: '(c4) Test(g) (::)' };
    const included = buildLatexDocument([block], settings);
    assert.ok(included.texContent.indexOf('Translation example') > included.texContent.lastIndexOf('\\officescore{'));
    const omitted = buildLatexDocument([{ ...block, printTranslation: false }], settings);
    assert.ok(!omitted.texContent.includes('Translation example'));
    assert.equal(Object.keys(omitted.gabcFiles).length, 1);
    assert.equal(block.content, 'Translation example');
  }
});

test('escapes every LaTeX special character', () => {
  assert.equal(escLtx('&'), '\\&');
  assert.equal(escLtx('%'), '\\%');
  assert.equal(escLtx('$'), '\\$');
  assert.equal(escLtx('#'), '\\#');
  assert.equal(escLtx('{'), '\\{');
  assert.equal(escLtx('}'), '\\}');
  assert.equal(escLtx('~'), '\\textasciitilde{}');
  assert.equal(escLtx('^'), '\\textasciicircum{}');
});

test("'_' is escaped — the character that used to kill the document", () => {
  assert.equal(escLtx('_'), '\\_');
  assert.equal(escLtx('snake_case'), 'snake\\_case');
  assert.equal(escLtx('a_b_c'), 'a\\_b\\_c');
});

test('a backslash does not have its own replacement re-escaped', () => {
  // The braces in \textbackslash{} are output, not input: a second pass over
  // them would give "a\textbackslash\{\}b" and a broken document.
  assert.equal(escLtx('\\'), '\\textbackslash{}');
  assert.equal(escLtx('a\\b'), 'a\\textbackslash{}b');
});

test('every special character at once, in one pass', () => {
  assert.equal(
    escLtx('\\&%$#_{}~^'),
    '\\textbackslash{}\\&\\%\\$\\#\\_\\{\\}\\textasciitilde{}\\textasciicircum{}',
  );
});

test('versicle and response glyphs become macros', () => {
  assert.equal(escLtx('℣'), '\\versicle{}');
  assert.equal(escLtx('℟'), '\\response{}');
  assert.equal(escLtx('℣. Deus, in adiutórium'), '\\versicle{}. Deus, in adiutórium');
});

test('UTF-8 and ordinary text are left alone', () => {
  // LuaLaTeX + fontspec handle these directly.
  assert.equal(escLtx('Glória Patri, et Fílio'), 'Glória Patri, et Fílio');
  assert.equal(escLtx('in sǽcula sæculórum'), 'in sǽcula sæculórum');
  assert.equal(escLtx(''), '');
});

test('Gregorio exports keep red responsory stars and define response signs', () => {
  const blocks: Block[] = [{
    id: 'rb',
    type: 'antiphon',
    content: 'Responsory',
    // Bare is the form present in the affected OCO antiphons.
    gabcScore: '(c4) Re(f)spon(g)de,(f) \\greheightstar(;) '
      + 'V/.(::) Verse(f) R/.(::)',
  }];
  const settings: OfficeSettings = {
    paperSize: 'A4', baseFontSize: 12, fontFamily: 'serif',
    rubricColor: '#C00000', lineSpacing: 'normal',
  };
  const rendered = buildLatexDocument(blocks, settings);
  const gabc = Object.values(rendered.gabcFiles)[0];

  assert.match(gabc, /<v>\\greheightstar<\/v>/);
  assert.match(gabc, /<sp>V\/<\/sp>/);
  assert.match(gabc, /<sp>R\/<\/sp>/);
  assert.match(rendered.texContent, /\\def\\Vbar\{\{\\color\{rubricred\}\\gothVbar\}\}/);
  assert.match(rendered.texContent, /\\def\\Rbar\{\{\\color\{rubricred\}\\gothRbar\}\}/);
});

test('the \\x00 sentinel names contain no escapable character', () => {
  // htmlToLatex turns <strong>/<em> into \x00NAME\x00 sentinels, runs escLtx
  // over the result, and only then expands them into \textbf{...} etc. So a
  // sentinel name holding any character in the escape table is rewritten
  // ("BOLD_OPEN" -> "BOLD\_OPEN"), the expansion pass no longer matches it,
  // and the raw \x00 reaches lualatex: "Text line contains an invalid
  // character". That is exactly what happened when '_' was added.
  //
  // Read out of the source rather than duplicated here, so renaming a
  // sentinel cannot quietly escape this check.
  const source = fs.readFileSync(path.join(import.meta.dirname, 'book-renderer.ts'), 'utf8')
    // Comments out first: the note above the escape table quotes the old
    // "\x00BOLD_OPEN\x00" by name to explain what went wrong, and that is
    // prose, not a sentinel in use.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  // [^\\] rather than a class of the characters a name is *allowed* to hold:
  // a name containing the very characters this test hunts for must not be
  // able to hide from it by failing to match.
  const names = [...source.matchAll(/\\x00([^\\]+?)\\x00/g)].map((m) => m[1]);

  assert.ok(names.length >= 6, `expected to find the sentinels, found ${names.length}`);
  for (const name of new Set(names)) {
    assert.equal(escLtx(name), name, `sentinel "${name}" is altered by escLtx`);
  }
});

const office: Block[] = [
  { id: 'a', type: 'heading', content: 'LAUDS — Morning Prayer' },
  { id: 'b', type: 'subheading', content: 'Wednesday, December 23, 2026' },
  { id: 'c', type: 'subheading', content: 'December 23' },
  { id: 'd', type: 'heading', content: 'PSALMODY' },
  { id: 'e', type: 'antiphon', content: 'Ant. 1. Peace be within you.', gabcScore: 'annotation: 1g;\n%%\n(c4) Fi(f)at(g) \\greheightstar() pax.(h) (::) E(h) u(h) o(g) u(f) a(g) e.(f) (::)' },
  { id: 'f', type: 'rubric', content: 'Psalm 122' },
  { id: 'g', type: 'psalm', lang: 'en', content: 'I rejoiced *\nwhen they said.' },
  { id: 'h', type: 'antiphon', content: 'Ant. 1. Peace be within you.', gabcScore: 'annotation: 1g;\n%%\n(c4) Fi(f)at(g) \\greheightstar() pax.(h) (::) E(h) u(h) o(g) u(f) a(g) e.(f) (::)' },
  { id: 'i', type: 'page-break', content: '' },
  { id: 'j', type: 'heading', content: 'READING' },
  { id: 'k', type: 'text', content: 'Ier 30, 21a. 22\nThus says the Lord.' },
  { id: 'l', type: 'heading', content: 'DISMISSAL' },
  { id: 'm', type: 'antiphon', content: 'V. Let us bless the Lord.', gabcScore: '(c4) Be(h)ne(h)di(h)cá(h)mus.(h) (::)' },
];

test('an office is set as the psalter book sets it', () => {
  const { texContent: tex, gabcFiles } = buildLatexDocument(office, {} as OfficeSettings);
  // The day in red over the Hour, and once.
  assert.ok(tex.indexOf('Wednesday, December~23, 2026') < tex.lastIndexOf('Lauds — Morning'));
  assert.doesNotMatch(tex, /\noindent [^\n]*\bDecember~?23\\par/);
  assert.match(Object.values(gabcFiles)[0], /annotation: Ant\. 1;\nannotation: 1g;/);
  assert.match(tex, /\\begin\{psalmcolumns\}/);
  assert.match(tex, /\\MakeUppercase\{READING\} \(Ier\s30, 21a\. 22\)/);
  assert.match(tex, /\n\\newpage\n/);
  assert.doesNotMatch(tex, /OFFICERAW/);
  // After its psalm the antiphon is its words; what is no antiphon is not called one.
  assert.match(tex, /Ant\.\}\}\\enspace Fiat pax\./);
  assert.equal(Object.keys(gabcFiles).length, 2);
  assert.doesNotMatch(tex, /enspace [^\n]*Let us bless/);
  assert.equal(Object.keys(buildLatexDocument(office, { repeatWithNotes: true } as OfficeSettings).gabcFiles).length, 3);
});

test('an uploaded score and a page break stand where they were put', () => {
  const { texContent, imageFiles } = buildLatexDocument([
    { id: 'a', type: 'text', content: 'Before' },
    { id: 'b', type: 'hymn', content: 'Words of it', musicDataUri: 'data:image/png;base64,AAAA' },
    { id: 'c', type: 'text', content: 'After' },
  ], {} as OfficeSettings);
  assert.deepEqual(Object.keys(imageFiles), ['score-0.png']);
  const at = ['Before', '\\includegraphics[width=\\linewidth]{score-0.png}', 'Words of~it', 'After'].map(s => texContent.lastIndexOf(s));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(at.every(n => n > 0));
});

test('page 1 is on the left, or on the right where that is asked', () => {
  const office: Block[] = [{ id: 'a', type: 'text', content: 'Lord, hear us.' }];
  const tex = (more: Partial<OfficeSettings>) => buildLatexDocument(office, more as OfficeSettings).texContent;
  const margins = { marginsIn: { top: 0.5, bottom: 0.5, inner: 0.8, outer: 0.5 } };
  assert.match(tex(margins), /inner=0\.5in, outer=0\.8in/);
  assert.match(tex({}), /\\fancyfoot\[LO,RE\]/);
  assert.match(tex({}), /\\fancyhead\[LO\]/);
  assert.match(tex({ ...margins, firstPage: 'right' }), /inner=0\.8in, outer=0\.5in/);
  assert.match(tex({ firstPage: 'right' }), /\\fancyfoot\[LE,RO\]/);
});

test('one antiphon can have its notes again after its psalm, or not, whatever the page says', () => {
  const ant = { type: 'antiphon' as const, content: 'Ant. 1. Come.', gabcScore: '(c4) Ve(g)ni.(h) (::)' };
  const office = (repeatNotes?: boolean): Block[] => [{ id: 'h', type: 'heading', content: 'PSALMODY' }, { id: 'a', ...ant }, { id: 'p', type: 'psalm', content: 'A psalm *\nof one verse.' }, { id: 'b', ...ant, repeatNotes }];
  const scores = (blocks: Block[], repeatWithNotes = false) => Object.keys(buildLatexDocument(blocks, { repeatWithNotes } as OfficeSettings).gabcFiles).length;
  assert.equal(scores(office(true)), scores(office()) + 1);
  assert.equal(scores(office(false), true), scores(office()));
});

test('a long strophe may part between verses, and a heading keeps two staves with it, not four', () => {
  const verse = (n: number) => `Verse ${n} *\nits end ${n}.`;
  const psalm = (n: number): Block[] => [{ id: 'h', type: 'heading', content: 'PSALMODY' }, { id: 'a', type: 'antiphon', content: 'Ant. 1. Come.', gabcScore: '(c4) Ve(g)ni.(h) (::)' },
    { id: 't', type: 'psalm-title', content: 'Psalm 1' }, { id: 'v', type: 'first-verse', content: 'Beátus', gabcScore: '(c4) Be(g)á(h)tus(h)' },
    { id: 'p', type: 'psalm', lang: 'la', content: Array.from({ length: n }, (_, k) => verse(k)).join('\n') }];
  const tex = (n: number) => buildLatexDocument(psalm(n), {} as OfficeSettings).texContent.split('\\begin{document}')[1];
  assert.doesNotMatch(tex(5), /penalty200/);
  assert.match(tex(9), /its end 1\.\\par\\penalty200/);
  assert.doesNotMatch(tex(9), /psalmstar\}?\\par\\penalty200|its end 0\.\\par|its end 7\.\\par/);
  for (const [, staves] of tex(5).matchAll(/\+([\d.]+)\\officechantstaff/g)) assert.ok(Number(staves) <= 2);
});
