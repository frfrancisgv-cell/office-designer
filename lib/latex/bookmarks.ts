import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { getBookCatalog } from '@/lib/psalter-book/catalog';
import { buildContentsTree, type ContentsNode } from '@/lib/psalter-book/contents';
import type { BookSection, PsalterBlock } from '@/lib/psalter-book/types';

/**
 * The PDF's bookmarks (the owner, 21 December 2026): the parts, their seasons and weeks, the days
 * and feasts, and each day's Hours. The chapters are typeset apart and merged with qpdf, so the
 * bookmarks are written into the finished file, from the folios the anchors recorded.
 */
export interface Bookmark { title: string; page: number; children: Bookmark[] }

/** The anchor of a section's nth Hour heading, written by the renderer after the heading. */
export const hourAnchor = (sectionId: string, n: number) => `h:${sectionId}:${n}`;

/** «Advent — Week I — Sunday», «Advent — Week I — Monday», …: under «Season of Advent» the season is dropped, and the week heads its days. */
function groupByName(nodes: Bookmark[], under: string): Bookmark[] {
  const split = nodes.map((node) => node.title.split(' — '));
  const rest = (from: number, to: number) => nodes.slice(from, to).map((node, k) => ({ ...node, title: split[from + k].slice(1).join(' — ') }));
  if (nodes.length && split.every((parts) => parts.length > 1 && parts[0] === split[0][0]) && under.includes(split[0][0])) {
    return groupByName(rest(0, nodes.length), under);
  }
  const out: Bookmark[] = [];
  for (let i = 0; i < nodes.length;) {
    let end = i + 1;
    while (end < nodes.length && split[i].length > 1 && split[end].length > 1 && split[end][0] === split[i][0]) end += 1;
    out.push(end - i === 1 ? nodes[i] : { title: split[i][0], page: nodes[i].page, children: groupByName(rest(i, end), split[i][0]) });
    i = end;
  }
  return out;
}

/** As they are printed: a feast given in two volumes of the Liturgia Horarum (31 May) is marked once, and an Hour named twice on a page too. */
function inOrder(marks: Bookmark[]): Bookmark[] {
  const out: Bookmark[] = [];
  for (const mark of marks) {
    const same = mark.children.length ? out.find((m) => m.title === mark.title && m.children.length) : undefined;
    if (same) { same.children = inOrder([...same.children, ...mark.children]); same.page = Math.min(same.page, mark.page); } else out.push(mark);
  }
  return out.sort((a, b) => a.page - b.page)
    .filter((mark, i, all) => !i || mark.title !== all[i - 1].title || mark.page !== all[i - 1].page);
}

export function bookBookmarks(
  sections: { section: BookSection; blocks: PsalterBlock[] }[],
  pages: Record<string, number>,
  saintsByMonth: boolean,
): Bookmark[] {
  const printed = sections.filter((item) => item.blocks.length > 0);
  const hours = new Map(printed.map(({ section, blocks }) => {
    const marks = blocks.filter((b) => b.type === 'hour-heading').flatMap((b, n) => {
      const page = pages[hourAnchor(section.id, n)];
      const title = b.textEn.replace(/<[^>]*>/g, '').replace(/\s*\(.*\)$/, '').replace(/\s+/g, ' ').trim();
      return page && title ? [{ title, page, children: [] as Bookmark[] }] : [];
    });
    return [section.id, marks] as const;
  }));
  // A day's title alone, its Hour left out of the book («22 December — Office of Readings»), is no mark of that Hour.
  const titleOnly = new Set(printed.filter(({ blocks }) => blocks.every((b) => b.type === 'day-heading' || b.type === 'rubric')).map(({ section }) => section.id));
  const build = (node: ContentsNode): Bookmark[] => {
    const own = node.sectionId ? hours.get(node.sectionId) ?? [] : [];
    // A section that is an Hour («17 December — Lauds») is marked at its heading, after the feast's
    // title and life; one filed as an Hour this edition leaves out, by the Hours it does print.
    const name = node.label.match(/^(.* — )?(?:Invitatory|Office of Readings|Lauds|Daytime Prayer|(?:First |Second )?Vespers|Compline|Feast texts)$/);
    if (name && own.length) return own.map((mark) => ({ ...mark, title: `${name[1] ?? ''}${mark.title}` }));
    // A feast's title and life alone, filed under an Hour: the feast's own mark leads there.
    if (name && node.sectionId && (/^sanctis-/.test(node.sectionId) || titleOnly.has(node.sectionId))) return [];
    let children = [...(own.length > 1 ? own : []), ...groupByName(inOrder(node.children.flatMap(build)), node.label)];
    // A section alone in its chapter («Complete Ordinary») says no more than the chapter.
    if (node.children.length === 1 && node.children[0].sectionId && !own.length) children = children[0]?.children ?? [];
    const page = firstPage(node);
    return page ? [{ title: node.label, page, children }] : [];
  };
  const firstPage = (node: ContentsNode): number | undefined =>
    (node.sectionId && pages[`s:${node.sectionId}`]) || node.children.map(firstPage).find(Boolean);
  return buildContentsTree(printed.map((item) => item.section), getBookCatalog(), saintsByMonth).flatMap(build);
}

/** The PDF with its bookmarks, closed below the first level; page 1 is its first sheet. */
export async function withBookmarks(pdf: Buffer, bookmarks: Bookmark[]): Promise<Buffer> {
  if (!bookmarks.length) return pdf;
  const run = promisify(execFile);
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'psalter-marks-'));
  try {
    const [input, update, output] = ['in.pdf', 'marks.json', 'out.pdf'].map((name) => path.join(dir, name));
    await fs.promises.writeFile(input, pdf);
    const json = async (...args: string[]) =>
      JSON.parse((await run('qpdf', ['--json=2', ...args, input], { timeout: 120_000, maxBuffer: 256 * 1024 * 1024 })).stdout);
    const sheets = ((await json('--json-key=pages')).pages as { object: string }[]).map((p) => p.object);
    const [head, { trailer }] = (await json('--json-key=qpdf', '--json-object=trailer')).qpdf;
    const root = trailer.value['/Root'] as string;
    const catalog = (await json('--json-key=qpdf', `--json-object=${root.split(' ').slice(0, 2).join(',')}`)).qpdf[1][`obj:${root}`].value;

    let last = head.maxobjectid as number;
    const objects: Record<string, { value: Record<string, unknown> }> = {};
    const ref = (n: number) => `${n} 0 R`;
    const write = (marks: Bookmark[], parent: number): { first: string; last: string } => {
      const ids = marks.map(() => ++last);
      marks.forEach((mark, i) => {
        const below = mark.children.length ? write(mark.children, ids[i]) : undefined;
        objects[`obj:${ref(ids[i])}`] = { value: {
          '/Title': `u:${mark.title}`,
          '/Parent': ref(parent),
          '/Dest': [sheets[Math.min(mark.page, sheets.length) - 1], '/Fit'],
          ...(i > 0 ? { '/Prev': ref(ids[i - 1]) } : {}),
          ...(i < ids.length - 1 ? { '/Next': ref(ids[i + 1]) } : {}),
          ...(below ? { '/First': below.first, '/Last': below.last, '/Count': -mark.children.length } : {}),
        } };
      });
      return { first: ref(ids[0]), last: ref(ids[ids.length - 1]) };
    };
    const outlines = ++last;
    const ends = write(bookmarks, outlines);
    objects[`obj:${ref(outlines)}`] = { value: { '/Type': '/Outlines', '/First': ends.first, '/Last': ends.last, '/Count': bookmarks.length } };
    objects[`obj:${root}`] = { value: { ...catalog, '/Outlines': ref(outlines) } };
    await fs.promises.writeFile(update, JSON.stringify({ version: 2, qpdf: [{ ...head, maxobjectid: last }, objects] }));
    await run('qpdf', [input, `--update-from-json=${update}`, output], { timeout: 120_000 });
    return await fs.promises.readFile(output);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}
