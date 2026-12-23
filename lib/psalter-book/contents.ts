import type { BookPart, BookSection } from './types';
import { MONTHS_EN, sectionDate } from './section-date';

export interface ContentsNode {
  id: string;
  label: string;
  sectionId?: string;
  children: ContentsNode[];
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOURS: Record<string, string> = {
  all: 'Day section', invitatory: 'Invitatory', readings: 'Office of Readings',
  lauds: 'Lauds', daytime: 'Daytime Prayer', vespers: 'Vespers',
  vespers1: 'First Vespers', vespers2: 'Second Vespers', compline: 'Compline',
};

function readable(label: string): string {
  return label.replace(/Tempus Adventus\s*—?\s*/g, '')
    .replace(/Tempus (?:Nativitatis|paschale)\s*—?\s*/g, '')
    .replace(/Temp\. Quadragesimæ\s*—?\s*/g, '')
    .replace(/Hebdomada|Hebd\.?/g, 'Week').replace(/Dominica/g, 'Sunday')
    .replace(/Feria II\b/g, 'Monday').replace(/Feria III\b/g, 'Tuesday')
    .replace(/Feria IV\b/g, 'Wednesday').replace(/Feria V\b/g, 'Thursday')
    .replace(/Feria VI\b/g, 'Friday').replace(/Sabbato/g, 'Saturday')
    .replace(/Ad Off Lectionis/g, 'Office of Readings').replace(/Ad Laudes matutinas/g, 'Lauds')
    .replace(/Ad I Vesperas/g, 'First Vespers').replace(/Ad II Vesperas/g, 'Second Vespers')
    .replace(/Ad Vesperas/g, 'Vespers').replace(/Ad Horam mediam/g, 'Daytime Prayer')
    .replace(/Ad Invitatorium/g, 'Invitatory').trim();
}

/** Shared hierarchy for on-screen contents and the printed contents page. */
export function buildContentsTree(sections: BookSection[], catalog: BookPart[], saintsByMonth = false): ContentsNode[] {
  const locations = new Map(catalog.flatMap(part => part.chapters.flatMap(chapter =>
    chapter.sections.map(section => [section.id, { part, chapter }] as const))));
  const roots: ContentsNode[] = [];
  const getGroup = (nodes: ContentsNode[], id: string, label: string) => {
    let node = nodes.find(node => node.id === id);
    if (!node) { node = { id, label, children: [] }; nodes.push(node); }
    return node;
  };
  for (const section of sections) {
    if (section.id === 'praenotanda-frontispiece') continue;
    const location = locations.get(section.id);
    if (!location) continue;
    const { part, chapter } = location;
    const root = getGroup(roots, part.id, part.titleEn);
    // A one-volume book's Saints run by month, not by the edition's volumes.
    const month = saintsByMonth && part.id === 'proprium-de-sanctis' ? sectionDate(section)?.month : undefined;
    // There, each volume's opening page of the Saints is the part's own page, not an entry under it.
    if (saintsByMonth && part.id === 'proprium-de-sanctis' && !month && section.titleLa === 'Proprium de Sanctis') {
      root.sectionId ??= section.id;
      continue;
    }
    const group = month ? getGroup(root.children, `sanctis-month-${month}`, MONTHS_EN[month - 1])
      : saintsByMonth && part.id === 'proprium-de-sanctis' ? root
      : part.chapters.length === 1 ? root : getGroup(root.children, chapter.id, chapter.titleEn);
    let parent = group;
    let label = readable(section.titleEn);
    const psalter = section.id.match(/^psalterium-w[1-4]-d([0-6])-(.+)$/);
    if (psalter) {
      parent = getGroup(group.children, `${chapter.id}-day-${psalter[1]}`, DAYS[Number(psalter[1])]);
      label = HOURS[psalter[2]] || label;
    } else if (part.id === 'proprium-de-sanctis') {
      const pieces = section.titleEn.split(' — ');
      // A feast and its date (or a movable feast's day) heads its Hours.
      if (pieces.length >= 2 && (/\d/.test(pieces[1]) || section.filedOn)) {
        const feast = `${pieces[0]} — ${pieces[1]}`;
        parent = getGroup(group.children, `${chapter.id}-${feast}`, feast);
        label = readable(pieces.slice(2).join(' — ')) || 'Feast texts';
      }
    }
    parent.children.push({ id: section.id, label, sectionId: section.id, children: [] });
  }
  for (const root of roots) for (const chapter of root.children) for (const day of chapter.children) {
    if (day.children.length === 1 && day.children[0].label === 'Day section') {
      day.sectionId = day.children[0].sectionId;
      day.children = [];
    }
  }
  return roots;
}

export function flattenContents(nodes: ContentsNode[], depth = 0): Array<{ node: ContentsNode; depth: number }> {
  return nodes.flatMap(node => [{ node, depth }, ...flattenContents(node.children, depth + 1)]);
}
