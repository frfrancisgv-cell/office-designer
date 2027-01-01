import { applyCalendarMoves, insertMovableSupplements, insertSupplementSaints } from './supplement';
import fs from 'fs';
import path from 'path';
import {
  applySectionSelectionChange,
  buildBookEditionPresets,
  estimateSectionPageCount,
  getCanonicalChapterSectionIds,
  getCanonicalPartSectionIds,
} from './book-presets';
import { buildSaintSearchIndex, saintGroupKey } from './saint-search';
import type {
  BookChapter,
  BookEditionPreset,
  BookPart,
  BookSection,
  HourKey,
  SeasonalPsalmInsertion,
} from './types';

export {
  applySectionSelectionChange,
  buildBookEditionPresets,
  estimateSectionPageCount,
  getCanonicalChapterSectionIds,
  getCanonicalPartSectionIds,
};

export interface RawLiturgiaLine {
  top: number;
  bottom: number;
  x0: number;
  x1: number;
  size: number;
  red: boolean;
  bold: boolean;
  text: string;
}

export interface RawLiturgiaPage {
  pdf: number;
  tome: number;
  page: number;
  crumb: string[];
  lines: RawLiturgiaLine[];
}

let cachedPages: RawLiturgiaPage[] | null = null;
let cachedPageByPdf: Map<number, RawLiturgiaPage> | null = null;
let cachedCatalog: BookPart[] | null = null;
let cachedSectionMap: Map<string, BookSection> | null = null;

/**
 * Misprints of a single line of the source that only its place shows
 * («tome:page:line as printed» → as it should read; «#2» where the page prints the line twice
 * and the second is the misprint).
 */
const SOURCE_LINE_MISPRINTS: Record<string, string> = {
  // A psalm named by one number alone, or without its «Ps» (the same responsory has «88 (89)» in another place), and a title with the æ undone.
  '1:1042:RESPONSORIUM\tCf. Ps 5, 12; 88, 16b-17a': 'RESPONSORIUM\tCf. Ps 5, 12; 88 (89), 16b-17a',
  '3:1134:RESPONSORIUM\tCf. Ps 5, 12; 88, 16b-17a': 'RESPONSORIUM\tCf. Ps 5, 12; 88 (89), 16b-17a',
  '3:403:cf. 40 (41), 10b; 2 Sam 19, 1': 'cf. Ps 40 (41), 10b; 2 Sam 19, 1',
  '3:1241:vel:': 'Vel:',
  // The collect of a virgin or holy woman, whose own words are «quam venerámur», named a man.
  '3:1641:Deus, qui nos annua beáti N. festivitáte lætíficas,': 'Deus, qui nos ánnua beátæ N. festivitáte lætíficas,',
  '3:1660:Deus, qui nos ánnua beáti N. festivitáte lætíficas,': 'Deus, qui nos ánnua beátæ N. festivitáte lætíficas,',
  // The comma that the same collect has in its other eight copies.
  '1:1244:da, quæ´ sumus, ut quam venerámur offício, étiam piæ': 'da, quæ´ sumus, ut, quam venerámur offício, étiam piæ',
  '2:1740:da, quæ´ sumus, ut quam venerámur offício, étiam piæ': 'da, quæ´ sumus, ut, quam venerámur offício, étiam piæ',
  '3:1641:da, quæ´ sumus, ut quam venerámur offício, étiam piæ': 'da, quæ´ sumus, ut, quam venerámur offício, étiam piæ',
  '4:1627:da, quæ´ sumus, ut quam venerámur offício, étiam piæ': 'da, quæ´ sumus, ut, quam venerámur offício, étiam piæ',
  '3:1200:S. IOSEPHINAE BAKHITA, VIRGINIS': 'S. IOSEPHINÆ BAKHITA, VIRGINIS',
  // A Common cited by a page in the middle of it, or by one of another Common, where the other saints' notes have the Invitatory's.
  '3:1143:De Communi unius martyris, 1531, vel virginum, 1595.': 'De Communi unius martyris, 1531, vel virginum, 1594.',
  '3:1193:De Communi unius martyris, 1531, vel virginum, 1595.': 'De Communi unius martyris, 1531, vel virginum, 1594.',
  '3:1353:De Communi unius martyris, 1531, vel virginum, 1595.': 'De Communi unius martyris, 1531, vel virginum, 1594.',
  '3:1416:De Communi unius martyris, 1531, vel virginum, 1595.': 'De Communi unius martyris, 1531, vel virginum, 1594.',
  '2:1460:De Communi plurimorum martyrum, 1589.': 'De Communi plurimorum martyrum, 1585.',
  '4:1119:De Communi unius martyris, 1512, vel virginum, 1526.': 'De Communi unius martyris, 1512, vel virginum, 1576.',
  // Responsories that cite a verse they do not quote (another book, a chapter or verse that does not exist), each compared
  // with the words sung; and four whose verses are run together or parted by the wrong stop.
  '1:247:RESPONSORIUM\tDt 18, 18; Lc 20, 9; cf. Io 6, 14': 'RESPONSORIUM\tDt 18, 18; Lc 20, 13; cf. Io 6, 14',
  '2:607:RESPONSORIUM\tCf. Apc 19, 7; Mt 24, 30': 'RESPONSORIUM\tCf. Apc 10, 7; Mt 24, 30',
  '2:1440:RESPONSORIUM\tIer 15, 19. 29; 2 Pe 2, 1': 'RESPONSORIUM\tIer 15, 19. 20; 2 Pe 2, 1',
  '2:1464:RESPONSORIUM\tCf. Eccli 4, 17ia.c': 'RESPONSORIUM\tCf. Eccle 4, 17ac',
  '3:76:RESPONSORIUM\tCf. Ex 32, 11. 13, 14; 33, 17': 'RESPONSORIUM\tCf. Ex 32, 11. 13. 14; 33, 17',
  '3:155:RESPONSORIUM\tCf. Gal 4, 28. 31; 5, 1a; 2 Cor 3, 1': 'RESPONSORIUM\tCf. Gal 4, 28. 31; 5, 1a; 2 Cor 3, 17',
  '3:445:RESPONSORIUM\tEph 6, 12. 14a, 2 Par 20, 17a': 'RESPONSORIUM\tEph 6, 12. 14a; 2 Par 20, 17a',
  '3:447:RESPONSORIUM\t1 Cor 10, 1b-2. 11a. 34a': 'RESPONSORIUM\t1 Cor 10, 1b-2. 11a. 3-4a',
  '2:1316:RESPONSORIUM\tCf. Mt 11, 29 a.b. 30, 11, 28': 'RESPONSORIUM\tCf. Mt 11, 29ab. 30. 28',
  '3:1202:RESPONSORIUM\tCf. Mt 11, 29a.b. 30, 11, 28': 'RESPONSORIUM\tCf. Mt 11, 29ab. 30. 28',
  '3:1259:RESPONSORIUM\tCf. Eccli 4, 17a.c': 'RESPONSORIUM\tCf. Eccle 4, 17ac',
  '3:1293:RESPONSORIUM\t2 Tim 4, 25; cf. Act 20, 28': 'RESPONSORIUM\t2 Tim 4, 2. 5; cf. Act 20, 28',
  '3:1357:RESPONSORIUM\tCf Mt 5, 44b-45a. 48': 'RESPONSORIUM\tCf. Mt 5, 44b-45a. 48',
  '4:349:RESPONSORIUM\tPs 101 (102), 2, cf. 18; 129 (130), 2b': 'RESPONSORIUM\tPs 101 (102), 2. cf. 18; 129 (130), 2b',
  '4:372:RESPONSORIUM\tEst 4, 17 c. 17 d. cf. 17 h': 'RESPONSORIUM\tEst 4, 17c. 17d. cf. 17h',
  '4:385:RESPONSORIUM\tCf. Sap 11, 23. 24. 28; Eccli 36, 1': 'RESPONSORIUM\tCf. Sap 11, 23. 24. 26; Eccli 36, 1',
  '4:437:RESPONSORIUM\tIdt 21; Tit 2, 12': 'RESPONSORIUM\tIud 21; Tit 2, 12',
  // 2 January, Office of Readings: the second reading is headed as a short reading.
  '1:1038:LECTIO BREVIS': 'LECTIO ALTERA',
  // Second Sunday of Lent, Daytime Prayer: every other Sunday of Lent cites the Hour's own hymn, p. 35.
  '2:126:HYMNUS, 33.': 'HYMNUS, 35.',
  // Three citations of a Common's page: St Joseph's Second Vespers sent to the middle of a reading, Sts Peter
  // and Paul's to the psalms of Our Lady's Common, and the Holy Name of Mary to the Dedication of a Church.
  '2:1366:1719.': '1731.',
  '3:1340:Psalmi et canticum de Communi Apostolorum, 1469.': 'Psalmi et canticum de Communi Apostolorum, 1499.',
  // The example of a leap year's two Sunday letters names 3, 10, 17 January, 21 and 28 February and 6, 13 March as the
  // Sundays of 2004, in all four volumes: that year they were Saturdays, and the letters d and c fall on the day after.
  '1:100:usque ad diem 24 februarii: 3, 10, 17 ianuarii ... 21': 'usque ad diem 24 februarii: 4, 11, 18 ianuarii ... 22',
  '1:100:quæ dies dominicas ostendit a die 24: 28 februarii, 6,': 'quæ dies dominicas ostendit a die 24: 29 februarii, 7,',
  '1:100:13 martii, etc.': '14 martii, etc.',
  '2:16:usque ad diem 24 februarii: 3, 10, 17 ianuarii ... 21': 'usque ad diem 24 februarii: 4, 11, 18 ianuarii ... 22',
  '2:16:quæ dies dominicas ostendit a die 24: 28 februarii, 6,': 'quæ dies dominicas ostendit a die 24: 29 februarii, 7,',
  '2:16:13 martii, etc.': '14 martii, etc.',
  '3:16:usque ad diem 24 februarii: 3, 10, 17 ianuarii ... 21': 'usque ad diem 24 februarii: 4, 11, 18 ianuarii ... 22',
  '3:16:quæ dies dominicas ostendit a die 24: 28 februarii, 6,': 'quæ dies dominicas ostendit a die 24: 29 februarii, 7,',
  '3:16:13 martii, etc.': '14 martii, etc.',
  '4:16:usque ad diem 24 februarii: 3, 10, 17 ianuarii ... 21': 'usque ad diem 24 februarii: 4, 11, 18 ianuarii ... 22',
  '4:16:quæ dies dominicas ostendit a die 24: 28 februarii, 6,': 'quæ dies dominicas ostendit a die 24: 29 februarii, 7,',
  '4:16:13 martii, etc.': '14 martii, etc.',
  // The Common of Doctors sent to the Benedictus for the Invitatory psalm: every other place of its volume says 565, or 515.
  '3:1582:Psalmus invitatorius, ut in Ordinario, 568.': 'Psalmus invitatorius, ut in Ordinario, 565.',
  '4:1568:Psalmus invitatorius, ut in Ordinario, 518.': 'Psalmus invitatorius, ut in Ordinario, 515.',
  // The fifteen others of its kind have a semicolon between the two Sundays.
  '3:1723:63, dominica X, 275.': '63; dominica X, 275.',
  '4:1197:De Communi B. Mariæ Virginis,1414, præter sequentia:': 'De Communi B. Mariæ Virginis, 1440, præter sequentia:',
  // The third volume's Ordinary, which every edition prints, cites its Appendix thirty pages too low: the canticles for Vigils
  // in the Office for the Dead, the Lord's Prayer's formulas, the blessings and the penitential act among the Gospels of the
  // Vigils. The first and fourth volumes cite theirs rightly (26 December 2026).
  '3:570:ca et legitur Evangelium, sicut in Appendice, 1689,': 'ca et legitur Evangelium, sicut in Appendice, 1719,',
  '3:573:Appendice, 1727.': 'Appendice, 1757.',
  '3:574:Appendix, 1728).': 'Appendix, 1758).',
  '3:581:Appendice, 1727.': 'Appendice, 1757.',
  '3:582:Appendix, 1728).': 'Appendix, 1758).',
  '3:583:1734).': '1764).',
  // Verse numbers misprinted in one volume or two, right in the others. The English follows them:
  // «114» for 104 set Psalm 119's v. 114 for its v. 104, and «1» for 2 lost the opening of Psalm 69.
  // Stars and commas of the canticles and of Psalm 126 that one printing lost or added.
  '3:833:iustæ et veræ viæ tuæ,': 'iustæ et veræ viæ tuæ, *',
  '3:1027:sicut in holocáusto aríetum et taurórum': 'sicut in holocáusto aríetum et taurórum *',
  '3:1027:et sicut in mílibus agnórum pínguium': 'et sicut in mílibus agnórum pínguium;',
  '4:1334:Salus et glória et virtus Deo nostro,': 'Salus et glória et virtus Deo nostro, *',
  '3:1500:« Magnificávit Dóminus fácere cum eis ». *': '« Magnificávit Dóminus fácere cum eis ».',
  '1:743:41#2': '45',
  '3:900:114': '104',
  '4:850:114': '104',
  '3:947:1': '2',
  '4:897:1': '2',
  // Misprints of one volume, seen beside the same reading in another. The Chair of Peter lost a line of St Leo in
  // Volume II, and Our Lady of Guadalupe has a reading's title that is not hers in Volume IV: hers is Song 2, 12,
  // as the English book prints it.
  '2:1332:céteris dedit, quidquid áliis non negávit.':
    'céteris vóluit esse princípibus, numquam nisi per ipsum dedit quidquid áliis non negávit.',
  '4:1405:Quomodo Christum sequi?': 'Vox turturis audita est in terra nostra',
  '1:995:Dóminum': 'Dóminum.',
  '1:960:Et, ego, cum veníssem ad vos, fratres, veni non': 'Et ego, cum veníssem ad vos, fratres, veni non',
  '1:988:effecit, ut illic in honorem Beátæ Mariæ Virginis de Gua-': 'effecit, ut illic in honorem Beatæ Mariæ Virginis de Gua-',
  '2:1313:ipso constántem manet in tribulatióne. Deus illum': 'ipso constánter manet in tribulatióne. Deus illum',
  '2:1322:der Wissenschaften, 19, Wien 1970, p. 246)': 'der Wissenschaften, 19, Wien 1870, p. 246)',
  '2:1409:inquit — nolíte contristári! Scitis nos hæc pátimur': 'inquit — nolíte contristári! Scitis quia hæc pátimur',
  '2:1458:frui optátis, scitóte nullam esse viam pleniórem': 'frui optátis, scitóte nullam esse viam planiórem',
  '2:1495:titúdinem, ut plúrimi assérerent tempóribus Apo-': 'titúdinem, ut plúrimi assérerent a tempóribus Apo-',
  // Luke 24, 25 is «tardi corde» in Volume I and in the responsory of Volume III.
  '2:1844:Et ipse dixit ad eos: « O stulti et tardi ad credén-': 'Et ipse dixit ad eos: « O stulti et tardi corde ad credén-',
  '3:1725:Et ipse dixit ad eos: « O stulti et tardi ad cre-': 'Et ipse dixit ad eos: « O stulti et tardi corde ad cre-',
  '4:1711:Et ipse dixit ad eos: « O stulti et tardi ad cre-': 'Et ipse dixit ad eos: « O stulti et tardi corde ad cre-',
};

/**
 * Psalm 118, 15-16. Most printings have «Vox iubilatiónis et salútis / in tabernáculis iustórum: * / «Déxtera Dómini fecit
 * virtútem! † / Déxtera Dómini exaltáta est * / …»: a flex after the mediant, which no tone can sing. Four have it right,
 * and the English with them: the verse's star is after «salútis», and the right hand's three lines are a verse to themselves.
 */
const PSALM_118_MARKS: [RegExp, string][] = [
  [/^Vox iubilatiónis et salútis$/, 'Vox iubilatiónis et salútis *'],
  [/^in tabernáculis iustórum: \*$/, 'in tabernáculis iustórum:'],
  [/^(« ?Déxtera Dómini fecit virtútem!)$/, '$1 †'],
  [/^Déxtera Dómini exaltáta est;?(?: \*)?$/, 'Déxtera Dómini exaltáta est; *'],
];

export function getAllLiturgiaPages(): RawLiturgiaPage[] {
  if (cachedPages) return cachedPages;
  const jsonlPath = path.join(process.cwd(), 'liturgia-horarum', 'pages.jsonl');
  if (!fs.existsSync(jsonlPath)) {
    cachedPages = [];
    cachedPageByPdf = new Map();
    return cachedPages;
  }
  const raw = fs.readFileSync(jsonlPath, 'utf-8');
  const pages: RawLiturgiaPage[] = [];
  const byPdf = new Map<number, RawLiturgiaPage>();
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as RawLiturgiaPage;
      // A lone speck between lines («.», «,», «’») is not text: one split «gravíssi- | mis» into two paragraphs.
      parsed.lines = parsed.lines.filter((ln) => !/^\s*[.,:’‘´/^-]\s*$/.test(ln.text));
      const printed = new Map<string, number>();
      for (const ln of parsed.lines) {
        const nth = (printed.get(ln.text) ?? 0) + 1;
        printed.set(ln.text, nth);
        const fix = SOURCE_LINE_MISPRINTS[`${parsed.tome}:${parsed.page}:${ln.text}${nth > 1 ? `#${nth}` : ''}`];
        if (fix) ln.text = fix;
        // A direction that Volume II, which has no red, set at the size of the text (Saint Louis de Montfort's second collect
        // ran on in the first, and had no English): a line «Vel:» is always a direction.
        if (!ln.red && ln.size === 30.4 && /^vel(?: alia)?:$/i.test(ln.text.trim())) ln.size = 28.8;
        // Ash Wednesday's Isaiah, in Volume II, is the one reading set at the size of the directions: it was cut after its first line.
        // Its two parts begin at «Clama» and «Numquid tale».
        if (!ln.red && parsed.tome === 2 && (parsed.page === 39 || (parsed.page === 38 && ln.top > 720))) {
          if (ln.size === 28.8) ln.size = 30.4;
          if (/^(?:Clama fórtiter|Numquid tale)/.test(ln.text)) ln.x0 = 112;
        }
        // The end of a reading's title set in red (the Assumption's «De Epístula beáti Pauli apóstoli / ad Ephésios 1, 16 — 2, 10»)
        // is still the title: as a direction it left the title without its book.
        if (ln.red && /^ad \p{Lu}\p{L}+\s+\d/u.test(ln.text) && /^(?:De|Ex) Ep[ií]stula [^\d]*$/.test(parsed.lines[parsed.lines.indexOf(ln) - 1]?.text ?? '')) ln.red = false;
        for (const [wrong, right] of PSALM_118_MARKS) ln.text = ln.text.replace(wrong, right);
      }
      pages.push(parsed);
      byPdf.set(parsed.pdf, parsed);
    } catch {
      // skip malformed line
    }
  }
  cachedPages = pages;
  cachedPageByPdf = byPdf;
  return pages;
}

export function getPagesSlice(pdfStart: number, pdfEnd: number): RawLiturgiaPage[] {
  getAllLiturgiaPages();
  if (!cachedPageByPdf) return [];
  const res: RawLiturgiaPage[] = [];
  for (let pdf = pdfStart; pdf <= pdfEnd; pdf++) {
    const p = cachedPageByPdf.get(pdf);
    if (p) res.push(p);
  }
  return res;
}

interface DayDefinition {
  week: 1 | 2 | 3 | 4;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  dayLa: string;
  dayEn: string;
  pdfStart: number;
  pdfEnd: number;
  pageStart: number;
  pageEnd: number;
  seasonalInsertions?: SeasonalPsalmInsertion[];
}

const PSALTER_DAYS: DayDefinition[] = [
  // Week I
  { week: 1, dayOfWeek: 0, dayLa: 'Dominica', dayEn: 'Sunday', pdfStart: 3998, pdfEnd: 4019, pageStart: 589, pageEnd: 610 },
  { week: 1, dayOfWeek: 1, dayLa: 'Feria II', dayEn: 'Monday', pdfStart: 4020, pdfEnd: 4038, pageStart: 611, pageEnd: 629 },
  { week: 1, dayOfWeek: 2, dayLa: 'Feria III', dayEn: 'Tuesday', pdfStart: 4039, pdfEnd: 4057, pageStart: 630, pageEnd: 648 },
  { week: 1, dayOfWeek: 3, dayLa: 'Feria IV', dayEn: 'Wednesday', pdfStart: 4058, pdfEnd: 4075, pageStart: 649, pageEnd: 666 },
  { week: 1, dayOfWeek: 4, dayLa: 'Feria V', dayEn: 'Thursday', pdfStart: 4076, pdfEnd: 4094, pageStart: 667, pageEnd: 685 },
  { week: 1, dayOfWeek: 5, dayLa: 'Feria VI', dayEn: 'Friday', pdfStart: 4095, pdfEnd: 4113, pageStart: 686, pageEnd: 704 },
  {
    week: 1,
    dayOfWeek: 6,
    dayLa: 'Sabbato',
    dayEn: 'Saturday',
    pdfStart: 4114,
    pdfEnd: 4126,
    pageStart: 705,
    pageEnd: 717,
    seasonalInsertions: [
      {
        position: 'append-readings-psalmody',
        seasonLabelLa: 'In Tempore Adventus, Nativitatis, Quadragesimæ et Paschæ: Psalmus 104 (105)',
        seasonLabelEn: 'In Advent, Christmas, Lent, and Easter Time: Psalm 105 (104)',
        tome: 1,
        pdfStart: 649,
        pdfEnd: 652,
      },
    ],
  },
  // Week II
  { week: 2, dayOfWeek: 0, dayLa: 'Dominica', dayEn: 'Sunday', pdfStart: 4127, pdfEnd: 4149, pageStart: 718, pageEnd: 740 },
  { week: 2, dayOfWeek: 1, dayLa: 'Feria II', dayEn: 'Monday', pdfStart: 4150, pdfEnd: 4167, pageStart: 741, pageEnd: 758 },
  { week: 2, dayOfWeek: 2, dayLa: 'Feria III', dayEn: 'Tuesday', pdfStart: 4168, pdfEnd: 4185, pageStart: 759, pageEnd: 776 },
  { week: 2, dayOfWeek: 3, dayLa: 'Feria IV', dayEn: 'Wednesday', pdfStart: 4186, pdfEnd: 4205, pageStart: 777, pageEnd: 796 },
  { week: 2, dayOfWeek: 4, dayLa: 'Feria V', dayEn: 'Thursday', pdfStart: 4206, pdfEnd: 4225, pageStart: 797, pageEnd: 816 },
  { week: 2, dayOfWeek: 5, dayLa: 'Feria VI', dayEn: 'Friday', pdfStart: 4226, pdfEnd: 4243, pageStart: 817, pageEnd: 834 },
  {
    week: 2,
    dayOfWeek: 6,
    dayLa: 'Sabbato',
    dayEn: 'Saturday',
    pdfStart: 4244,
    pdfEnd: 4257,
    pageStart: 835,
    pageEnd: 848,
    seasonalInsertions: [
      {
        position: 'append-readings-psalmody',
        seasonLabelLa: 'In Tempore Adventus, Nativitatis, Quadragesimæ et Paschæ: Psalmus 105 (106)',
        seasonLabelEn: 'In Advent, Christmas, Lent, and Easter Time: Psalm 106 (105)',
        tome: 1,
        pdfStart: 740,
        // The psalm ends, with its antiphon and rubric, at the top of p. 744.
        pdfEnd: 744,
      },
    ],
  },
  // Week III
  { week: 3, dayOfWeek: 0, dayLa: 'Dominica', dayEn: 'Sunday', pdfStart: 4258, pdfEnd: 4279, pageStart: 849, pageEnd: 870 },
  { week: 3, dayOfWeek: 1, dayLa: 'Feria II', dayEn: 'Monday', pdfStart: 4280, pdfEnd: 4298, pageStart: 871, pageEnd: 889 },
  { week: 3, dayOfWeek: 2, dayLa: 'Feria III', dayEn: 'Tuesday', pdfStart: 4299, pdfEnd: 4316, pageStart: 890, pageEnd: 907 },
  { week: 3, dayOfWeek: 3, dayLa: 'Feria IV', dayEn: 'Wednesday', pdfStart: 4317, pdfEnd: 4335, pageStart: 908, pageEnd: 926 },
  { week: 3, dayOfWeek: 4, dayLa: 'Feria V', dayEn: 'Thursday', pdfStart: 4336, pdfEnd: 4354, pageStart: 927, pageEnd: 945 },
  { week: 3, dayOfWeek: 5, dayLa: 'Feria VI', dayEn: 'Friday', pdfStart: 4355, pdfEnd: 4373, pageStart: 946, pageEnd: 964 },
  { week: 3, dayOfWeek: 6, dayLa: 'Sabbato', dayEn: 'Saturday', pdfStart: 4374, pdfEnd: 4387, pageStart: 965, pageEnd: 978 },
  // Week IV
  { week: 4, dayOfWeek: 0, dayLa: 'Dominica', dayEn: 'Sunday', pdfStart: 4388, pdfEnd: 4409, pageStart: 979, pageEnd: 1000 },
  { week: 4, dayOfWeek: 1, dayLa: 'Feria II', dayEn: 'Monday', pdfStart: 4410, pdfEnd: 4428, pageStart: 1001, pageEnd: 1019 },
  { week: 4, dayOfWeek: 2, dayLa: 'Feria III', dayEn: 'Tuesday', pdfStart: 4429, pdfEnd: 4446, pageStart: 1020, pageEnd: 1037 },
  { week: 4, dayOfWeek: 3, dayLa: 'Feria IV', dayEn: 'Wednesday', pdfStart: 4447, pdfEnd: 4464, pageStart: 1038, pageEnd: 1055 },
  { week: 4, dayOfWeek: 4, dayLa: 'Feria V', dayEn: 'Thursday', pdfStart: 4465, pdfEnd: 4482, pageStart: 1056, pageEnd: 1073 },
  {
    week: 4,
    dayOfWeek: 5,
    dayLa: 'Feria VI',
    dayEn: 'Friday',
    pdfStart: 4483,
    pdfEnd: 4500,
    pageStart: 1074,
    pageEnd: 1091,
    seasonalInsertions: [
      {
        position: 'append-readings-psalmody',
        seasonLabelLa: 'In Tempore Adventus, Nativitatis, Quadragesimæ et Paschæ: Psalmus 77 (78), 1-39',
        seasonLabelEn: 'In Advent, Christmas, Lent, and Easter Time: Psalm 78 (77), 1-39',
        tome: 1,
        pdfStart: 910,
        pdfEnd: 913,
      },
    ],
  },
  {
    week: 4,
    dayOfWeek: 6,
    dayLa: 'Sabbato',
    dayEn: 'Saturday',
    pdfStart: 4501,
    pdfEnd: 4513,
    pageStart: 1092,
    pageEnd: 1104,
    seasonalInsertions: [
      {
        position: 'append-readings-psalmody',
        seasonLabelLa: 'In Tempore Adventus, Nativitatis, Quadragesimæ et Paschæ: Psalmus 77 (78), 40-72',
        seasonLabelEn: 'In Advent, Christmas, Lent, and Easter Time: Psalm 78 (77), 40-72',
        tome: 1,
        pdfStart: 923,
        pdfEnd: 926,
      },
    ],
  },
];

const ROMAN_WEEKS: Record<1 | 2 | 3 | 4, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
};

function buildPsalteriumChapters(): BookChapter[] {
  const chapters: BookChapter[] = [
    {
      id: 'psalterium-intro',
      partId: 'psalterium',
      titleLa: 'Proœmium in Psalterium',
      titleEn: 'Introduction to the Four-Week Psalter',
      sections: [
        {
          id: 'psalterium-intro-norma',
          partId: 'psalterium',
          chapterId: 'psalterium-intro',
          titleLa: 'Psalterium per quattuor hebdomadas distributum',
          titleEn: 'The Psalter Distributed over Four Weeks',
          tome: 3,
          pdfStart: 3996,
          pdfEnd: 3997,
          pageStart: 587,
          pageEnd: 588,
          hourFilter: 'all',
        },
      ],
    },
  ];

  for (const week of [1, 2, 3, 4] as const) {
    const rw = ROMAN_WEEKS[week];
    const chapterId = `psalterium-w${week}`;
    const days = PSALTER_DAYS.filter((d) => d.week === week);
    const sections: BookSection[] = [];

    for (const d of days) {
      const baseId = `psalterium-w${week}-d${d.dayOfWeek}`;
      // 1. Full-day section (contains all hours for this day)
      sections.push({
        id: `${baseId}-all`,
        partId: 'psalterium',
        chapterId,
        titleLa: `Hebdomada ${rw} — ${d.dayLa} (Omnia Officia)`,
        titleEn: `Week ${rw} — ${d.dayEn} (Full Day)`,
        subtitleLa: `Tomus III, pp. ${d.pageStart}–${d.pageEnd}`,
        subtitleEn: `All Hours for ${d.dayEn} of Week ${rw}`,
        tome: 3,
        pdfStart: d.pdfStart,
        pdfEnd: d.pdfEnd,
        pageStart: d.pageStart,
        pageEnd: d.pageEnd,
        week,
        dayOfWeek: d.dayOfWeek,
        hourFilter: 'all',
        seasonalInsertions: d.seasonalInsertions,
      });

      // 2. Individual Hour sections for granular preview/export
      const dayHours: { key: HourKey; la: string; en: string }[] =
        d.dayOfWeek === 0
          ? [
              { key: 'vespers1', la: 'Ad I Vesperas', en: 'First Vespers' },
              { key: 'invitatory', la: 'Ad Invitatorium', en: 'Invitatory' },
              { key: 'readings', la: 'Ad Officium lectionis', en: 'Office of Readings' },
              { key: 'lauds', la: 'Ad Laudes matutinas', en: 'Lauds' },
              { key: 'daytime', la: 'Ad Horam mediam', en: 'Daytime Prayer (Terce / Sext / None)' },
              { key: 'vespers2', la: 'Ad II Vesperas', en: 'Second Vespers' },
            ]
          : d.dayOfWeek === 6
          ? [
              { key: 'invitatory', la: 'Ad Invitatorium', en: 'Invitatory' },
              { key: 'readings', la: 'Ad Officium lectionis', en: 'Office of Readings' },
              { key: 'lauds', la: 'Ad Laudes matutinas', en: 'Lauds' },
              { key: 'daytime', la: 'Ad Horam mediam', en: 'Daytime Prayer (Terce / Sext / None)' },
            ]
          : [
              { key: 'invitatory', la: 'Ad Invitatorium', en: 'Invitatory' },
              { key: 'readings', la: 'Ad Officium lectionis', en: 'Office of Readings' },
              { key: 'lauds', la: 'Ad Laudes matutinas', en: 'Lauds' },
              { key: 'daytime', la: 'Ad Horam mediam', en: 'Daytime Prayer (Terce / Sext / None)' },
              { key: 'vespers', la: 'Ad Vesperas', en: 'Vespers' },
            ];

      for (const h of dayHours) {
        sections.push({
          id: `${baseId}-${h.key}`,
          partId: 'psalterium',
          chapterId,
          titleLa: `Hebd. ${rw} ${d.dayLa} — ${h.la}`,
          titleEn: `Week ${rw} ${d.dayEn} — ${h.en}`,
          tome: 3,
          pdfStart: d.pdfStart,
          pdfEnd: d.pdfEnd,
          pageStart: d.pageStart,
          pageEnd: d.pageEnd,
          week,
          dayOfWeek: d.dayOfWeek,
          hourFilter: h.key,
          seasonalInsertions: h.key === 'readings' ? d.seasonalInsertions : undefined,
        });
      }
    }

    chapters.push({
      id: chapterId,
      partId: 'psalterium',
      titleLa: `Hebdomada ${rw} Psalterii`,
      titleEn: `Week ${rw} of the Psalter`,
      subtitleLa: 'Dominica ad Sabbatum',
      subtitleEn: 'Sunday through Saturday',
      sections,
    });
  }

  return chapters;
}

function repairOfficeBoundaries(sections: BookSection[], pages: RawLiturgiaPage[]): void {
  const byPdf = new Map(pages.map(page => [page.pdf, page]));
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/æ/gi, 'ae').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\bnovembri\b/g, 'novembris').trim();
  const expanded = (text: string) => text.replace(/Ad Off Lectionis/i, 'Ad Officium lectionis')
    .replace(/Feria II\b/i, 'Feria secunda').replace(/Feria III\b/i, 'Feria tertia')
    .replace(/Feria IV\b/i, 'Feria quarta').replace(/Feria V\b/i, 'Feria quinta').replace(/Feria VI\b/i, 'Feria sexta')
    // «Sabbato post Dom II» over «Sabbato post dominicam II post Pentecosten» (the Immaculate Heart).
    .replace(/\bpost Dom\b/i, 'post dominicam');
  for (let index = 1; index < sections.length; index++) {
    const previous = sections[index - 1], next = sections[index];
    if (next.pdfStart !== previous.pdfEnd + 1) continue;
    const page = byPdf.get(next.pdfStart), before = byPdf.get(previous.pdfEnd);
    if (!page || !before) continue;
    const difference = page.crumb.findIndex((crumb, i) => crumb !== before.crumb[i]);
    if (difference < 0) continue;
    let target = page.crumb[difference];
    if (/eodem/i.test(target) && !/\d/.test(target)) target += ` ${page.crumb[difference + 1] || ''}`;
    const headingKey = (text: string) => normalize(text).replace(/^die\s+/, '');
    // The first bookmark that changed may not be the printed heading («Hebd VI»
    // over «FERIA SEXTA», «Feria III post Epiph» over «DIE 8 IANUARII»): if it
    // is not found, a weekday or date below it is tried.
    const optionsOf = (t: string) => [headingKey(t), headingKey(expanded(t))];
    const fallbacks = page.crumb.slice(difference + 1).filter((crumb) => /^(Feria|Sabbato|Dominica|\d+ [a-z]+$)/i.test(crumb));
    const findHeading = (candidate: RawLiturgiaPage, options: string[]) => candidate.lines.find((line, index) =>
      options.some(option => option.length > 3
        && headingKey(`${line.text} ${candidate.lines[index + 1]?.text || ''}`).startsWith(option)));
    // Bookmark changes can lag or lead the actual printed heading by a page;
    // last, the page after it is tried: Lent IV's «Feria III» bookmark starts
    // on Monday's Vespers, a page before «FERIA TERTIA».
    const after = next.pdfEnd > next.pdfStart ? byPdf.get(next.pdfStart + 1) : undefined;
    const found = [[before, page], after ? [after] : []].flatMap((candidates) =>
      [optionsOf(target), fallbacks.flatMap(optionsOf)].flatMap((options) =>
        candidates.map((candidate) => ({ candidate, heading: findHeading(candidate, options) }))))
      .find((hit) => hit.heading);
    if (found?.heading) {
      const { candidate } = found;
      let { heading } = found;
      // A rank («Sollemnitas», «Festum»), the week of the Psalter («Hebd. II
      // Psalterii») or a second title («(DOMINICA II PASCHÆ)») stands under the
      // day's date and title («Die 6 ianuarii / vel dominica… / IN EPIPHANIA
      // DOMINI», «DOMINICA II PER ANNUM», «Feria V post Ss.mam Trinitatem /
      // SS.MI CORPORIS…»): the section starts at the date.
      {
        let at = candidate.lines.indexOf(heading);
        const titleLine = (text: string) => /^Die \d+\b|^vel\b|^In octava\b|^(?:Feria [IV]+|Sabbato|Dominica) post\b/i.test(text)
          || (/\p{Lu}{3}/u.test(text) && text === text.toUpperCase() && !/^(HYMNUS|PSALMODIA|LECTIO|RESPONSORIUM|PRECES|ORATIO|CANTICA|EVANGELIA)\b/.test(text));
        // A month's name heads the month, not its first day: it stays where it is.
        const month = (text: string) => /^(IANUARIUS|FEBRUARIUS|MARTIUS|APRILIS|MAIUS|IUNIUS|IULIUS|AUGUSTUS|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/.test(text);
        // «TEMPUS PASCHALE / I. USQUE AD ASCENSIONEM DOMINI / Ad Vesperas / HYMNUS», bookmarked «Hymnus»: the Hour over
        // the hymn, and the season's title over the Hour, begin its section (they closed Easter Sunday's last responsory).
        if (at > 0 && /^HYMNUS\b/.test(heading.text.trim()) && /^Ad (?:I{1,2} )?Vesperas$/.test(candidate.lines[at - 1].text.trim())) at--;
        while (at > 0 && titleLine(candidate.lines[at - 1].text.trim()) && !month(candidate.lines[at - 1].text.trim())) at--;
        heading = candidate.lines[at];
      }
      next.pdfStart = candidate.pdf;
      next.pageStart = candidate.page;
      next.startTop = heading.top;
      if (candidate.lines[0] === heading && candidate.pdf > previous.pdfStart) {
        previous.pdfEnd = candidate.pdf - 1;
        previous.pageEnd = byPdf.get(previous.pdfEnd)?.page ?? previous.pageEnd;
        previous.endTop = undefined;
      } else {
        previous.pdfEnd = candidate.pdf;
        previous.pageEnd = candidate.page;
        previous.endTop = heading.top;
      }
    }
  }
}

/**
 * Each saint of a day that keeps two or three is a section of his own. The source's bookmarks, from
 * which the sections are made, never name the second in volume III, and give the two of 25 May in
 * volume II one name: under «Eodem die 3 februarii / S. ANSGARII» the sections ran on, and Saint
 * Ansgar, Saint Sebastian, Saint Mary Magdalene de' Pazzi and Saints John Fisher and Thomas More had
 * no line in the contents, and no title, life or collect in the books without the Office of Readings,
 * while four that volumes II or IV also print stood twice in the companion (26 December 2026).
 */
function cutSaintsOfOneDay(sections: BookSection[], crumbs: Map<string, string[]>, allPages: RawLiturgiaPage[]): void {
  const byPdf = new Map(allPages.map((p) => [p.pdf, p]));
  for (let index = 0; index < sections.length; index++) {
    const section = sections[index];
    let begun = false;
    let cut: { page: RawLiturgiaPage; line: RawLiturgiaPage['lines'][number]; first: boolean } | undefined;
    for (let pdf = section.pdfStart; pdf <= section.pdfEnd && !cut; pdf++) {
      const page = byPdf.get(pdf);
      if (!page || page.tome !== section.tome) continue;
      for (const line of page.lines) {
        if (pdf === section.pdfStart && section.startTop !== undefined && line.top < section.startTop) continue;
        if (pdf === section.pdfEnd && section.endTop !== undefined && line.top >= section.endTop) break;
        if (begun && /^Eodem die \d+ \p{L}+$/u.test(line.text.trim())) { cut = { page, line, first: line === page.lines[0] }; break; }
        begun = true;
      }
    }
    if (!cut) continue;
    const { page, line, first } = cut;
    const [, base, n] = /^(sanctis-tome-\d+-\d+)(?:-(\d+))?$/.exec(section.id)!;
    const crumb = crumbs.get(section.id)!;
    const next: BookSection = {
      ...section, id: `${base}-${Number(n ?? 1) + 1}`, titleLa: [line.text.trim(), crumb.at(-1)].join(' — '),
      pdfStart: page.pdf, pageStart: page.page, startTop: first ? undefined : line.top,
    };
    // (The name after the date tells the two of 25 May apart.)
    crumbs.set(next.id, [crumb[0], `${line.text.trim()} ${page.lines[page.lines.indexOf(line) + 1]?.text ?? ''}`.trim(), crumb.at(-1)!]);
    section.pdfEnd = first ? page.pdf - 1 : page.pdf;
    section.pageEnd = byPdf.get(section.pdfEnd)?.page ?? section.pageEnd;
    section.endTop = first ? undefined : line.top;
    sections.splice(index + 1, 0, next);
  }
}

/**
 * The movable solemnities of the Lord (Ascension and Pentecost in Easter Time;
 * Trinity, Corpus Christi, the Sacred Heart and Christ the King per annum), whose
 * pages the source heads «Sollemnitates»; not the part's title page.
 */
function isSolemnityOfTheLord(p: RawLiturgiaPage): boolean {
  return p.crumb[0] === 'Sollemnitates' && p.crumb.length > 1;
}

function buildDynamicSeasonChapters(allPages: RawLiturgiaPage[]): BookChapter[] {
  const seasonDefinitions: {
    id: string;
    titleLa: string;
    titleEn: string;
    match: (p: RawLiturgiaPage) => boolean;
  }[] = [
    {
      id: 'tempore-adventus',
      titleLa: 'Tempus Adventus',
      titleEn: 'Season of Advent',
      // The season's hymns head it, crumbed «Proprium de tempore — Tempus Adventus — Hymnus».
      match: (p) => p.tome === 1 && (p.crumb[0] === 'Tempus Adventus' || isSeasonHymnPage(p, 'Tempus Adventus')),
    },
    {
      id: 'tempore-nativitatis',
      titleLa: 'Tempus Nativitatis',
      titleEn: 'Christmas Time',
      match: (p) =>
        p.tome === 1 &&
        (p.crumb[0] === 'Tempus Nativitatis' || p.crumb[0] === 'Sollemnitas'),
    },
    {
      id: 'tempore-quadragesimae',
      titleLa: 'Tempus Quadragesimæ et Triduum Paschale',
      titleEn: 'Lent and the Sacred Paschal Triduum',
      match: (p) =>
        p.tome === 2 &&
        (p.crumb[0] === 'Temp. Quadragesimæ' || p.crumb[0] === 'Hebdomada Sancta' || isSeasonHymnPage(p, 'Temp. Quadragesimæ')),
    },
    {
      id: 'tempore-paschali',
      titleLa: 'Tempus Paschale',
      titleEn: 'Easter Time',
      // Ascension and Pentecost are crumbed «Sollemnitates» among the Easter weeks.
      match: (p) => p.tome === 2 && (p.crumb[0] === 'Tempus paschale' || isSolemnityOfTheLord(p)),
    },
    {
      id: 'tempore-per-annum-1',
      titleLa: 'Tempus per Annum (Hebdomadæ I–XVII et Sollemnitates Domini)',
      titleEn: 'Ordinary Time (Weeks I–XVII and Solemnities of the Lord)',
      match: (p) =>
        p.tome === 3 &&
        (p.crumb[0] === 'Tempus per annum' || isSolemnityOfTheLord(p)),
    },
    {
      id: 'tempore-per-annum-2',
      titleLa: 'Tempus per Annum (Hebdomadæ XVIII–XXXIV)',
      titleEn: 'Ordinary Time (Weeks XVIII–XXXIV)',
      match: (p) =>
        p.tome === 4 &&
        (p.crumb[0] === 'Tempus per annum' || isSolemnityOfTheLord(p)),
    },
  ];

  const chapters: BookChapter[] = [];
  for (const def of seasonDefinitions) {
    const pages = allPages.filter(def.match);
    const sections: BookSection[] = [];
    let lastGroupKey = '';
    let hymnSections = 0;
    for (const page of pages) {
      // A season's hymns are crumbed under «Proprium de tempore»; read as the season's own.
      const p = page.crumb[0] === 'Proprium de tempore' ? { ...page, crumb: page.crumb.slice(1) } : page;
      const hymnPage = page !== p;
      // Sections are grouped by the source's own running heads, so that their
      // ids stay put; the misspelt ones are corrected only for the reader.
      const groupKey = p.crumb.slice(0, 3).join(' — ') || def.titleLa;
      const titleLa = p.crumb.slice(0, 3).map(fixTemporeCrumb).join(' — ') || def.titleLa;
      const prev = sections[sections.length - 1];
      if (!prev || lastGroupKey !== groupKey || prev.tome !== p.tome) {
        lastGroupKey = groupKey;
        // The hymns, found after the rest, keep the season's other ids where they were.
        const slug = hymnPage ? `${def.id}-hymnus-${++hymnSections}` : `${def.id}-${sections.length + 1 - hymnSections}`;
        sections.push({
          id: slug,
          partId: 'proprium-de-tempore',
          chapterId: def.id,
          titleLa,
          titleEn: englishTemporeTitle(titleLa),
          tome: p.tome,
          pdfStart: p.pdf,
          pdfEnd: p.pdf,
          pageStart: p.page,
          pageEnd: p.page,
          hourFilter: 'all',
        });
      } else {
        prev.pdfEnd = p.pdf;
        prev.pageEnd = p.page;
      }
    }
    repairOfficeBoundaries(sections, allPages);
    if (sections.length > 0) {
      chapters.push({
        id: def.id,
        partId: 'proprium-de-tempore',
        titleLa: def.titleLa,
        titleEn: def.titleEn,
        sections,
      });
    }
  }
  insertMovableSupplements(chapters);
  return chapters;
}

/** The source's running heads, where they are misspelt. */
function fixTemporeCrumb(crumb: string): string {
  return ({ 'Sacruum Triduum': 'Sacrum Triduum', 'Octavam Paschae': 'Octava Paschæ', '7 ianuarii': '7 Ianuarii' } as Record<string, string>)[crumb] ?? crumb;
}

const TEMPORE_SEASONS: Record<string, string> = {
  'Tempus Adventus': 'Advent', 'Tempus Nativitatis': 'Christmas Time', 'Temp. Quadragesimæ': 'Lent',
  'Tempus paschale': 'Easter Time', 'Tempus per annum': 'Ordinary Time', Sollemnitas: 'Solemnity', Sollemnitates: 'Solemnity',
  'Feria II post Pentecosten': 'Monday after Pentecost',
};
const TEMPORE_DAYS: Record<string, string> = {
  'Feria II': 'Monday', 'Feria III': 'Tuesday', 'Feria IV': 'Wednesday', 'Feria V': 'Thursday',
  'Feria VI': 'Friday', Sabbato: 'Saturday', Dominica: 'Sunday',
};
const TEMPORE_NAMES: Record<string, string> = {
  'post 16 Decembris': 'After 16 December', 'Antiphonæ': 'Antiphons', Hymnus: 'Hymns',
  'In Nativitate D.ni': 'The Nativity of the Lord', 'Sanctæ Familiæ': 'The Holy Family',
  'S. Dei Genetricis M.': 'Mary, the Holy Mother of God', 'A soll. Epiphaniæ': 'After the Epiphany',
  'Epiphania Domini': 'The Epiphany of the Lord', 'In Baptismate D.ni': 'The Baptism of the Lord',
  'In Conceptione Imm.': 'The Immaculate Conception', Cinerum: 'Ash Wednesday', 'Post cineres': 'After Ash Wednesday',
  'Hebd Sancta': 'Holy Week', 'Sacrum Triduum': 'The Sacred Paschal Triduum', 'Dominica Paschae': 'Easter Sunday',
  'Octava Paschæ': 'The Octave of Easter', 'Post Ascensione Domini': 'After the Ascension',
  'B. Mariæ Virginis Ecclesiæ Matris': 'Mary, Mother of the Church',
  'Ascensione Domini': 'The Ascension of the Lord', 'Dominica Pentecostes': 'Pentecost Sunday',
  'Sanctissimae Trinitatis': 'The Most Holy Trinity', 'SS.mi Corporis': 'The Most Holy Body and Blood of Christ',
  'Sacratissimi Cordis Iesu': 'The Most Sacred Heart of Jesus', 'D. N. Iesu Christi': 'Our Lord Jesus Christ',
  'universorum regis': 'King of the Universe',
  'Ad Off Lectionis': 'Office of Readings', 'Ad Laudes matutinas': 'Lauds', 'Ad Horam mediam': 'Daytime Prayer',
  'Ad Vesperas': 'Vespers', 'Ad Invitatorium': 'Invitatory', 'Ad Completorium': 'Compline',
  'Ad I Vesperas': 'First Vespers', 'Ad II Vesperas': 'Second Vespers',
  'Dominica in Palmis': 'Palm Sunday', 'Feria V in cena Domini': 'Holy Thursday',
  'Feria VI in passione D.ni': 'Good Friday', 'Sabbato Sancto': 'Holy Saturday',
};
const EN_MONTH: Record<string, string> = { decembris: 'December', ianuarii: 'January' };

/** «Tempus Adventus — Hebd I — Sabbato» in English: «Advent — Week I — Saturday». */
export function englishTemporeTitle(titleLa: string): string {
  const parts = titleLa.split(' — ').map((part, i) => {
    if (i === 1 && part === 'Dominica II' && titleLa.startsWith('Tempus Nativitatis')) return 'Second Sunday after the Nativity';
    if (i === 0) return TEMPORE_SEASONS[part] ?? part;
    if (TEMPORE_NAMES[part]) return TEMPORE_NAMES[part];
    if (TEMPORE_DAYS[part]) return TEMPORE_DAYS[part];
    let m = /^Hebd (\w+)$/.exec(part);
    if (m) return `Week ${m[1]}`;
    m = /^(?:Dominica|Dom) (\w+)$/.exec(part);
    if (m) return `Sunday ${m[1]}`;
    m = /^(Feria (?:II|III|IV|V|VI)|Sabbato) post Epiph$/.exec(part);
    if (m) return `${TEMPORE_DAYS[m[1]]} after the Epiphany`;
    m = /^(?:Die )?(\d+) (\p{L}+)$/u.exec(part);
    if (m && EN_MONTH[m[2].toLowerCase()]) return `${m[1]} ${EN_MONTH[m[2].toLowerCase()]}`;
    return part;
  });
  // «Week V — Sunday V» is «Week V — Sunday»; «Ash Wednesday — Wednesday», «Ash Wednesday».
  if (/^Week /.test(parts[1] ?? '') && /^Sunday [IVX]+$/.test(parts[2] ?? '')) parts[2] = 'Sunday';
  if (parts[1] === 'Ash Wednesday' && parts[2] === 'Wednesday') parts.splice(2, 1);
  return parts.join(' — ');
}

/** A page of a season's hymns, which the source crumbs «Proprium de tempore — <season> — Hymnus». */
function isSeasonHymnPage(p: RawLiturgiaPage, season: string): boolean {
  return p.crumb[0] === 'Proprium de tempore' && p.crumb[1] === season && p.crumb[2] === 'Hymnus';
}

function buildDynamicSanctoralChapters(allPages: RawLiturgiaPage[]): BookChapter[] {
  const saintIndex = buildSaintSearchIndex(allPages);
  const tomeDefs: { tome: 1 | 2 | 3 | 4; titleLa: string; titleEn: string }[] = [
    {
      tome: 1,
      titleLa: 'Proprium de Sanctis — Tomus I (Nov.–Ian.)',
      titleEn: 'Proper of Saints — Vol. I (Nov.–Jan.)',
    },
    {
      tome: 2,
      titleLa: 'Proprium de Sanctis — Tomus II (Feb.–Mai.)',
      titleEn: 'Proper of Saints — Vol. II (Feb.–May)',
    },
    {
      tome: 3,
      titleLa: 'Proprium de Sanctis — Tomus III (Ian.–Aug.)',
      titleEn: 'Proper of Saints — Vol. III (Jan.–Aug.)',
    },
    {
      tome: 4,
      titleLa: 'Proprium de Sanctis — Tomus IV (Aug.–Nov.)',
      titleEn: 'Proper of Saints — Vol. IV (Aug.–Nov.)',
    },
  ];

  const chapters: BookChapter[] = [];
  for (const td of tomeDefs) {
    const pages = allPages.filter(
      (p) => p.tome === td.tome && p.crumb[0] === 'Propr. de Sanctis'
    );
    const chapterId = `sanctis-tome-${td.tome}`;
    const sections: BookSection[] = [];
    const originalCrumbs = new Map<string, string[]>();
    for (const p of pages) {
      const label = p.crumb.slice(1, 3).join(' — ') || 'Proprium de Sanctis';
      const saint = saintIndex.get(saintGroupKey(p));
      const hourLabel = p.crumb.slice(/^eodem/i.test(p.crumb[1] ?? '') ? 3 : 2).join(' — ')
        .replace(/Ad Off Lectionis/g, 'Office of Readings').replace(/Ad Laudes matutinas/g, 'Lauds')
        .replace(/Ad I Vesperas/g, 'First Vespers').replace(/Ad II Vesperas/g, 'Second Vespers')
        .replace(/Ad Vesperas/g, 'Vespers').replace(/Ad Horam mediam/g, 'Daytime Prayer')
        .replace(/Ad Invitatorium/g, 'Invitatory');
      const prev = sections[sections.length - 1];
      if (!prev || prev.titleLa !== label) {
        sections.push({
          id: `${chapterId}-${sections.length + 1}`,
          partId: 'proprium-de-sanctis',
          chapterId,
          titleLa: label,
          titleEn: saint ? `${saint.name}${hourLabel ? ` — ${hourLabel}` : ''}` : label,
          searchTerms: saint?.aliases,
          tome: p.tome,
          pdfStart: p.pdf,
          pdfEnd: p.pdf,
          pageStart: p.page,
          pageEnd: p.page,
          hourFilter: 'all',
        });
        originalCrumbs.set(sections[sections.length - 1].id, p.crumb);
      } else {
        prev.pdfEnd = p.pdf;
        prev.pageEnd = p.page;
      }
    }
    repairOfficeBoundaries(sections, allPages);
    cutSaintsOfOneDay(sections, originalCrumbs, allPages);
    const logicalPages = sections.flatMap(section => pages.filter(page => page.pdf >= section.pdfStart && page.pdf <= section.pdfEnd).map(page => ({
      ...page, crumb: originalCrumbs.get(section.id)!, lines: page.lines.filter(line =>
        (page.pdf !== section.pdfStart || section.startTop === undefined || line.top >= section.startTop)
        && (page.pdf !== section.pdfEnd || section.endTop === undefined || line.top < section.endTop)),
    })));
    const correctedNames = buildSaintSearchIndex(logicalPages);
    for (const section of sections) {
      const crumb = originalCrumbs.get(section.id)!;
      // The one movable memorial among the Saints, named by its day, not its date.
      const name = /^Sabbato post Dom II$/i.test(crumb[1] || '')
        ? { name: 'The Immaculate Heart of the Blessed Virgin Mary — Saturday after the Second Sunday after Pentecost', aliases: ['Immaculate Heart of Mary'] }
        : correctedNames.get(saintGroupKey({ tome: section.tome, crumb } as RawLiturgiaPage));
      if (!name) continue;
      const hour = crumb.slice(/^eodem/i.test(crumb[1] || '') && !/\d/.test(crumb[1]) ? 3 : 2).join(' — ')
        .replace(/Ad Off Lectionis/g, 'Office of Readings').replace(/Ad Laudes matutinas/g, 'Lauds')
        .replace(/Ad I Vesperas/g, 'First Vespers').replace(/Ad II Vesperas/g, 'Second Vespers')
        .replace(/Ad Vesperas/g, 'Vespers').replace(/Ad Horam mediam/g, 'Daytime Prayer');
      section.titleEn = `${name.name}${hour ? ` — ${hour}` : ''}`;
      section.searchTerms = name.aliases;
      // Its Saturday falls between 30 May and 3 July; the volume prints it between
      // 31 May and 1 June, and a book by months sets it there, at the head of June.
      if (/^Sabbato post Dom II$/i.test(crumb[1] || '')) section.filedOn = { month: 6, day: 0 };
    }
    if (sections.length > 0) {
      chapters.push({
        id: chapterId,
        partId: 'proprium-de-sanctis',
        titleLa: td.titleLa,
        titleEn: td.titleEn,
        sections,
      });
    }
  }
  // Moves first, so that an added feast is set by the moved feasts' present dates.
  applyCalendarMoves(chapters);
  insertSupplementSaints(chapters);
  markRepeatedSaintOffices(chapters, allPages);
  return chapters;
}

/**
 * The four volumes repeat each other's saints where their seasons meet. An
 * office is a repeat when its words are all in that feast's offices from a
 * volume read before it (the per annum volumes first): spelling and
 * line-break differences aside, nothing longer than a few words is new. The
 * seasonal forms (Lenten commemorations with their own antiphons, Easter
 * alleluias, Advent antiphons) are not repeats.
 */
function markRepeatedSaintOffices(chapters: BookChapter[], allPages: RawLiturgiaPage[]): void {
  const byPdf = new Map(allPages.map((p) => [p.pdf, p]));
  const letters = (section: BookSection) => {
    let text = '';
    for (let pdf = section.pdfStart; pdf <= section.pdfEnd; pdf++) {
      const page = byPdf.get(pdf);
      if (!page || page.tome !== section.tome) continue;
      for (const line of page.lines) {
        if (pdf === section.pdfStart && section.startTop !== undefined && line.top < section.startTop) continue;
        if (pdf === section.pdfEnd && section.endTop !== undefined && line.top >= section.endTop) continue;
        text += line.text;
      }
    }
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/[^a-z]/g, '');
  };
  const GRAM = 10;
  const order = ['sanctis-tome-3', 'sanctis-tome-4', 'sanctis-tome-1', 'sanctis-tome-2'];
  // Per feast, what the volumes read so far print: their words, alleluias and offices.
  const feasts = new Map<string, { grams: Set<string>; alleluias: number; first: string; byTitle: Map<string, string>; volume: string }[]>();
  const feastOf = (section: BookSection) => section.titleEn.split(' — ').slice(0, 2).join(' — ');
  // The offices kept so far, by their title.
  const kept = new Map<string, { section: BookSection; text: string; alleluias: number }>();
  for (const chapter of [...chapters].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))) {
    // The most alleluias any one office of a feast has in this volume.
    const most = new Map<string, number>();
    for (const section of chapter.sections) {
      most.set(feastOf(section), Math.max(most.get(feastOf(section)) ?? 0, letters(section).split('alleluia').length - 1));
    }
    for (const section of chapter.sections) {
      const key = feastOf(section);
      const text = letters(section);
      const alleluias = text.split('alleluia').length - 1;
      const volumes = feasts.get(key) ?? [];
      const others = volumes.filter((v) => v.volume !== chapter.id);
      if (others.length) {
        const covered = new Uint8Array(text.length);
        for (let i = 0; i + GRAM <= text.length; i++) {
          const gram = text.slice(i, i + GRAM);
          if (others.some((v) => v.grams.has(gram))) covered.fill(1, i, i + GRAM);
        }
        let run = 0, longest = 0;
        for (const c of covered) { run = c ? 0 : run + 1; longest = Math.max(longest, run); }
        // A single alleluia is a responsory's Eastertide ending, not a form of its own, and two are
        // the endings of the Benedictus and Magnificat antiphons («T.P. …, allelúia»), which are
        // printed with the antiphon anyway: Saint Justin's and Saint Matthias's Lauds and Vespers
        // stood twice over. A feast with an Eastertide form (the Visitation) keeps all its offices.
        const seasonal = (most.get(key) ?? 0) > 2;
        if (longest < 40 && alleluias <= Math.max(...others.map((v) => v.alleluias)) + (seasonal ? 1 : 2)) {
          section.repeats = others.map((v) => v.byTitle.get(section.titleEn)).find(Boolean) ?? others[0].first;
          continue;
        }
      }
      const twin = kept.get(section.titleEn);
      if (twin && twin.section.chapterId !== section.chapterId) {
        // An office with all of an earlier volume's, and more, takes its place: Saint Scholastica's Lauds
        // and Vespers of the Lenten volume, whose Lauds stood after the same Lauds without the Vespers.
        let run = 0, longest = 0;
        const covered = new Uint8Array(twin.text.length);
        const grams = new Set<string>();
        for (let i = 0; i + GRAM <= text.length; i++) grams.add(text.slice(i, i + GRAM));
        for (let i = 0; i + GRAM <= twin.text.length; i++) if (grams.has(twin.text.slice(i, i + GRAM))) covered.fill(1, i, i + GRAM);
        for (const c of covered) { run = c ? 0 : run + 1; longest = Math.max(longest, run); }
        // (A Lenten commemoration has its own rule and antiphons, and stands beside the memorial.)
        const commemoration = /procommemoratione|temporequadragesimae/.test(text);
        if (longest < 40 && alleluias === twin.alleluias && twin.text.length >= 200 && !commemoration) twin.section.repeats = section.id;
        // The Easter volume's form of a feast that may fall within Easter Time or after it (the Visitation).
        // The feast is judged by its fullest office: its Office of Readings has two alleluias only.
        else if (section.tome === 2 && alleluias > twin.alleluias && (most.get(key) ?? 0) > 2) {
          section.paschalForm = 'within';
          twin.section.paschalForm = 'outside';
        }
      }
      if (!twin || twin.section.repeats) kept.set(section.titleEn, { section, text, alleluias });
      let mine = volumes.find((v) => v.volume === chapter.id);
      if (!mine) volumes.push(mine = { grams: new Set(), alleluias: 0, first: section.id, byTitle: new Map(), volume: chapter.id });
      for (let i = 0; i + GRAM <= text.length; i++) mine.grams.add(text.slice(i, i + GRAM));
      mine.alleluias += alleluias;
      if (!mine.byTitle.has(section.titleEn)) mine.byTitle.set(section.titleEn, section.id);
      feasts.set(key, volumes);
    }
  }
}

export function getBookCatalog(): BookPart[] {
  if (cachedCatalog) return cachedCatalog;
  const allPages = getAllLiturgiaPages();

  const catalog: BookPart[] = [
    // PART 1: PRAENOTANDA & GENERAL INSTRUCTION
    {
      id: 'praenotanda',
      titleLa: 'Prænotanda et Institutio Generalis',
      titleEn: 'Decrees, General Instruction and Roman Calendar',
      description: 'Title Page, Summarium (Table of Contents), Apostolic Constitution Laudis canticum, General Instruction of the Liturgy of the Hours (Ch. I–V), Table of Liturgical Days, and General Roman Calendar.',
      defaultIncludedInPsalter: true,
      chapters: [
        {
          id: 'praenotanda-iglh',
          partId: 'praenotanda',
          titleLa: 'Principia, Institutio Generalis et Calendarium',
          titleEn: 'Decrees, General Instruction and Liturgical Calendar',
          sections: [
            {
              id: 'praenotanda-frontispiece',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Titulus, Colophon et Summarium',
              titleEn: 'Title Page, Colophon and Table of Contents (Summarium)',
              tome: 1,
              pdfStart: 3,
              pdfEnd: 6,
              pageStart: 3,
              pageEnd: 6,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-decretum',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Decretum et Constitutio Apostolica «Laudis canticum»',
              titleEn: 'Decree and Apostolic Constitution “Laudis canticum”',
              tome: 1,
              pdfStart: 7,
              pdfEnd: 20,
              pageStart: 7,
              pageEnd: 20,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-iglh-c1',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Caput I: De momento Liturgiæ Horarum in vita Ecclesiæ',
              titleEn: 'Chapter I: Importance of the Liturgy of the Hours in the Life of the Church',
              tome: 1,
              pdfStart: 21,
              pdfEnd: 39,
              pageStart: 21,
              pageEnd: 39,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-iglh-c2',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Caput II: De sanctificatione diei seu de variis Horis liturgicis',
              titleEn: 'Chapter II: The Sanctification of the Day, or the Various Liturgical Hours',
              tome: 1,
              pdfStart: 40,
              pdfEnd: 53,
              pageStart: 40,
              pageEnd: 53,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-iglh-c3',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Caput III: De diversis elementis Liturgiæ Horarum',
              titleEn: 'Chapter III: The Various Elements of the Liturgy of the Hours',
              tome: 1,
              pdfStart: 54,
              pdfEnd: 77,
              pageStart: 54,
              pageEnd: 77,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-iglh-c4',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Caput IV: De variis celebrationibus in anno',
              titleEn: 'Chapter IV: The Various Celebrations throughout the Year',
              tome: 1,
              pdfStart: 78,
              pdfEnd: 87,
              pageStart: 78,
              pageEnd: 87,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-iglh-c5',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Caput V: De ritibus in celebratione in communi servandis',
              titleEn: 'Chapter V: The Rites to Be Observed in Common Celebration',
              tome: 1,
              pdfStart: 88,
              pdfEnd: 94,
              pageStart: 88,
              pageEnd: 94,
              hourFilter: 'all',
            },
            {
              id: 'praenotanda-liturgical-days', partId: 'praenotanda', chapterId: 'praenotanda-iglh',
              titleLa: 'Tabula dierum liturgicorum', titleEn: 'Table of Liturgical Days: Order of Precedence',
              tome: 1, pdfStart: 95, pdfEnd: 97, pageStart: 95, pageEnd: 97, hourFilter: 'all',
            },
            {
              id: 'praenotanda-historical-tables', partId: 'praenotanda', chapterId: 'praenotanda-iglh',
              titleLa: 'Tabella temporaria celebrationum mobilium', titleEn: 'Table of Movable Celebrations',
              tome: 1, pdfStart: 98, pdfEnd: 99, pageStart: 98, pageEnd: 99, hourFilter: 'all',
            },
            {
              id: 'praenotanda-sunday-letter', partId: 'praenotanda', chapterId: 'praenotanda-iglh',
              titleLa: 'De littera dominicali', titleEn: 'The Sunday Letter',
              tome: 1, pdfStart: 100, pdfEnd: 100, pageStart: 100, pageEnd: 100, hourFilter: 'all',
            },
            {
              id: 'praenotanda-calendarium',
              partId: 'praenotanda',
              chapterId: 'praenotanda-iglh',
              titleLa: 'Calendarium Romanum Generale',
              titleEn: 'General Roman Calendar',
              tome: 1,
              pdfStart: 101,
              pdfEnd: 112,
              pageStart: 101,
              pageEnd: 112,
              hourFilter: 'all',
            },
          ],
        },
      ],
    },

    // PART 2: ORDINARIUM LITURGIAE HORARUM
    {
      id: 'ordinarium',
      titleLa: 'Ordinarium Liturgiæ Horarum',
      titleEn: 'Ordinary of the Liturgy of the Hours',
      description: 'Complete Ordinary of each Hour, including Invitatory Psalms (95, 100, 67, 24), Te Deum, Benedictus, Magnificat, Nunc dimittis, and Final Marian Antiphons.',
      defaultIncludedInPsalter: true,
      chapters: [
        {
          id: 'ordinarium-main',
          partId: 'ordinarium',
          titleLa: 'Ordinarium Divini Officii',
          titleEn: 'Ordinary of the Divine Office',
          sections: [
            {
              id: 'ordinarium-all',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ordinarium Integrum',
              titleEn: 'Complete Ordinary (All Hours)',
              tome: 3,
              pdfStart: 3972,
              pdfEnd: 3995,
              pageStart: 563,
              pageEnd: 586,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-invitatorium',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Invitatorium (Psalmi 94, 99, 66, 23)',
              titleEn: 'At the Invitatory (Psalms 95, 100, 67, 24)',
              tome: 3,
              pdfStart: 3972,
              pdfEnd: 3975,
              pageStart: 563,
              pageEnd: 566,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-lectionis',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Officium lectionis et Hymnus Te Deum',
              titleEn: 'At the Office of Readings and Te Deum',
              tome: 3,
              pdfStart: 3976,
              pdfEnd: 3979,
              pageStart: 567,
              pageEnd: 570,
              endTop: 1120,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-laudes',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Laudes matutinas et Canticum Benedictus',
              titleEn: 'At Lauds and Canticle of Zechariah (Benedictus)',
              tome: 3,
              pdfStart: 3979,
              pdfEnd: 3983,
              pageStart: 570,
              pageEnd: 574,
              startTop: 1120,
              endTop: 1110,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-media',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Horam mediam (Ad Tertiam, Ad Sextam, Ad Nonam)',
              titleEn: 'At Daytime Prayer (Terce, Sext, None)',
              tome: 3,
              pdfStart: 3983,
              pdfEnd: 3988,
              pageStart: 574,
              pageEnd: 579,
              startTop: 1110,
              endTop: 370,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-vesperas',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Vesperas et Canticum Magnificat',
              titleEn: 'At Vespers and Canticle of Mary (Magnificat)',
              tome: 3,
              pdfStart: 3988,
              pdfEnd: 3991,
              pageStart: 579,
              pageEnd: 582,
              startTop: 370,
              endTop: 1210,
              hourFilter: 'all',
            },
            {
              id: 'ordinarium-completorium',
              partId: 'ordinarium',
              chapterId: 'ordinarium-main',
              titleLa: 'Ad Completorium, Nunc dimittis et Antiphonæ finales B.M.V.',
              titleEn: 'At Compline, Nunc dimittis and Marian Antiphons',
              tome: 3,
              pdfStart: 3991,
              pdfEnd: 3995,
              pageStart: 582,
              pageEnd: 586,
              startTop: 1210,
              hourFilter: 'all',
            },
          ],
        },
      ],
    },

    // PART 3: PSALTERIUM PER QUATTUOR HEBDOMADAS DISTRIBUTUM
    {
      id: 'psalterium',
      titleLa: 'Psalterium per Quattuor Hebdomadas Distributum',
      titleEn: 'The Four-Week Psalter',
      description: 'Complete Four-Week Psalter (Weeks I–IV, Sunday through Saturday, across First Vespers, Invitatory, Office of Readings with seasonal Psalms 105/106/78, Lauds, Daytime Prayer Terce/Sext/None, and Second Vespers).',
      defaultIncludedInPsalter: true,
      chapters: buildPsalteriumChapters(),
    },

    // PART 4: COMPLETORIUM (NIGHT PRAYER)
    {
      id: 'completorium',
      titleLa: 'Ad Completorium (Officium Nocturnum)',
      titleEn: 'Compline',
      description: 'Complete seven-day cycle of Compline (After First Vespers of Sunday through Friday, with Nunc dimittis and Marian Antiphons).',
      defaultIncludedInPsalter: true,
      chapters: [
        {
          id: 'completorium-hebdomada',
          partId: 'completorium',
          titleLa: 'Ad Completorium per Hebdomadam',
          titleEn: 'Compline Throughout the Week',
          sections: [
            {
              id: 'completorium-all',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Completorium Integrum (Dominica ad Feriam VI)',
              titleEn: 'Complete Compline (Sunday through Friday)',
              tome: 3,
              pdfStart: 4514,
              pdfEnd: 4531,
              pageStart: 1105,
              pageEnd: 1122,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-dom-v1',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Dominica — Post I Vesperas (Ps 4 et Ps 133)',
              titleEn: 'Sunday — After First Vespers (Psalms 4 and 134)',
              tome: 3,
              pdfStart: 4514,
              pdfEnd: 4516,
              pageStart: 1105,
              pageEnd: 1107,
              dayOfWeek: 6,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-dom-v2',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Dominica — Post II Vesperas (Ps 90)',
              titleEn: 'Sunday — After Second Vespers (Psalm 91)',
              tome: 3,
              pdfStart: 4517,
              pdfEnd: 4519,
              pageStart: 1108,
              pageEnd: 1110,
              endTop: 1100,
              dayOfWeek: 0,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-feria-2',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Feria II — Ad Completorium (Ps 85)',
              titleEn: 'Monday — Compline (Psalm 86)',
              tome: 3,
              pdfStart: 4519,
              pdfEnd: 4522,
              pageStart: 1110,
              pageEnd: 1113,
              startTop: 1100,
              endTop: 800,
              dayOfWeek: 1,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-feria-3',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Feria III — Ad Completorium (Ps 142)',
              titleEn: 'Tuesday — Compline (Psalm 143)',
              tome: 3,
              pdfStart: 4522,
              pdfEnd: 4524,
              pageStart: 1113,
              pageEnd: 1115,
              startTop: 800,
              endTop: 1150,
              dayOfWeek: 2,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-feria-4',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Feria IV — Ad Completorium (Ps 30, 2-6 et Ps 129)',
              titleEn: 'Wednesday — Compline (Psalms 31:2-6 and 130)',
              tome: 3,
              pdfStart: 4524,
              pdfEnd: 4527,
              pageStart: 1115,
              pageEnd: 1118,
              startTop: 1150,
              endTop: 500,
              dayOfWeek: 3,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-feria-5',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Feria V — Ad Completorium (Ps 15)',
              titleEn: 'Thursday — Compline (Psalm 16)',
              tome: 3,
              pdfStart: 4527,
              pdfEnd: 4529,
              pageStart: 1118,
              pageEnd: 1120,
              startTop: 500,
              endTop: 710,
              dayOfWeek: 4,
              hourFilter: 'compline',
            },
            {
              id: 'completorium-feria-6',
              partId: 'completorium',
              chapterId: 'completorium-hebdomada',
              titleLa: 'Feria VI — Ad Completorium (Ps 87)',
              titleEn: 'Friday — Compline (Psalm 88)',
              tome: 3,
              pdfStart: 4529,
              pdfEnd: 4531,
              pageStart: 1120,
              pageEnd: 1122,
              startTop: 710,
              dayOfWeek: 5,
              hourFilter: 'compline',
            },
          ],
        },
      ],
    },

    // PART 5: PSALMODIA COMPLEMENTARIS
    {
      id: 'complementaris',
      titleLa: 'Psalmodia Complementaris',
      titleEn: 'Complementary Psalmody',
      description: 'Gradual Psalms (Psalms 120–128) divided into Series I (Terce), Series II (Sext), and Series III (None).',
      defaultIncludedInPsalter: true,
      chapters: [
        {
          id: 'complementaris-main',
          partId: 'complementaris',
          titleLa: 'Psalmodia Complementaris ad Horam Mediam',
          titleEn: 'Complementary Psalmody for Daytime Prayer',
          sections: [
            {
              id: 'complementaris-all',
              partId: 'complementaris',
              chapterId: 'complementaris-main',
              titleLa: 'Series I, II et III (Psalmi 119–127)',
              titleEn: 'All Three Series: Terce, Sext, and None (Psalms 120–128)',
              tome: 3,
              pdfStart: 4532,
              pdfEnd: 4538,
              pageStart: 1123,
              pageEnd: 1129,
              hourFilter: 'daytime',
            },
            {
              id: 'complementaris-series-1',
              partId: 'complementaris',
              chapterId: 'complementaris-main',
              titleLa: 'Series I — Ad Tertiam (Psalmi 119, 120, 121)',
              titleEn: 'Series I — At Terce (Psalms 120, 121, 122)',
              tome: 3,
              pdfStart: 4532,
              pdfEnd: 4534,
              pageStart: 1123,
              pageEnd: 1125,
              endTop: 750,
              hourFilter: 'terce',
            },
            {
              id: 'complementaris-series-2',
              partId: 'complementaris',
              chapterId: 'complementaris-main',
              titleLa: 'Series II — Ad Sextam (Psalmi 122, 123, 124)',
              titleEn: 'Series II — At Sext (Psalms 123, 124, 125)',
              tome: 3,
              pdfStart: 4534,
              pdfEnd: 4536,
              pageStart: 1125,
              pageEnd: 1127,
              startTop: 750,
              endTop: 840,
              hourFilter: 'sext',
            },
            {
              id: 'complementaris-series-3',
              partId: 'complementaris',
              chapterId: 'complementaris-main',
              titleLa: 'Series III — Ad Nonam (Psalmi 125, 126, 127)',
              titleEn: 'Series III — At None (Psalms 126, 127, 128)',
              tome: 3,
              pdfStart: 4536,
              pdfEnd: 4538,
              pageStart: 1127,
              pageEnd: 1129,
              startTop: 840,
              hourFilter: 'none',
            },
          ],
        },
      ],
    },

    // PART 6: PROPRIUM DE TEMPORE
    {
      id: 'proprium-de-tempore',
      titleLa: 'Proprium de Tempore',
      titleEn: 'Proper of Time',
      description: 'Advent, Christmas Time, Lent, Sacred Paschal Triduum, Easter Time, Ordinary Time Weeks I–XXXIV, and Solemnities of the Lord in Ordinary Time.',
      defaultIncludedInPsalter: false,
      chapters: buildDynamicSeasonChapters(allPages),
    },

    // PART 7: PROPRIUM DE SANCTIS
    {
      id: 'proprium-de-sanctis',
      titleLa: 'Proprium de Sanctis',
      titleEn: 'Proper of Saints',
      description: 'Sanctoral cycle of Solemnities, Feasts, and Memorials across all four volumes of the Liturgia Horarum.',
      defaultIncludedInPsalter: false,
      chapters: buildDynamicSanctoralChapters(allPages),
    },

    // PART 8: COMMUNIA, OFFICIUM DEFUNCTORUM & APPENDIX
    {
      id: 'communia-et-appendix',
      titleLa: 'Communia, Officium Defunctorum et Appendix',
      titleEn: 'Commons of Saints, Office for the Dead and Appendix',
      description: 'Commons of the Dedication of a Church, Blessed Virgin Mary, Apostles, Martyrs, Pastors, Doctors, Virgins, Holy Men and Women, Office for the Dead, and Liturgical Appendices.',
      defaultIncludedInPsalter: false,
      chapters: [
        {
          id: 'communia-sanctorum',
          partId: 'communia-et-appendix',
          titleLa: 'Communia Sanctorum',
          titleEn: 'Commons of Saints',
          sections: [
            {
              id: 'commune-dedicationis',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Dedicationis Ecclesiæ',
              titleEn: 'Common of the Dedication of a Church',
              tome: 3,
              pdfStart: 4834,
              pdfEnd: 4856,
              pageStart: 1425,
              pageEnd: 1447,
              hourFilter: 'all',
            },
            {
              id: 'commune-bmv',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Beatæ Mariæ Virginis et Memoria S. Mariæ in Sabbato',
              titleEn: 'Common of the Blessed Virgin Mary and Saturday Memorial',
              tome: 3,
              pdfStart: 4857,
              pdfEnd: 4896,
              pageStart: 1448,
              pageEnd: 1487,
              hourFilter: 'all',
            },
            {
              id: 'commune-apostolorum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Apostolorum',
              titleEn: 'Common of Apostles',
              tome: 3,
              pdfStart: 4897,
              pdfEnd: 4912,
              pageStart: 1488,
              pageEnd: 1503,
              hourFilter: 'all',
            },
            {
              id: 'commune-plurimorum-martyrum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Plurimorum Martyrum',
              titleEn: 'Common of Several Martyrs',
              tome: 3,
              pdfStart: 4913,
              pdfEnd: 4934,
              pageStart: 1504,
              pageEnd: 1525,
              hourFilter: 'all',
            },
            {
              id: 'commune-unius-martyris',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Unius Martyris',
              titleEn: 'Common of One Martyr',
              tome: 3,
              pdfStart: 4935,
              pdfEnd: 4958,
              pageStart: 1526,
              pageEnd: 1549,
              hourFilter: 'all',
            },
            {
              id: 'commune-pastorum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Pastorum',
              titleEn: 'Common of Pastors',
              tome: 3,
              pdfStart: 4959,
              pdfEnd: 4990,
              pageStart: 1550,
              pageEnd: 1581,
              hourFilter: 'all',
            },
            {
              id: 'commune-doctorum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Doctorum Ecclesiæ',
              titleEn: 'Common of Doctors of the Church',
              tome: 3,
              pdfStart: 4991,
              pdfEnd: 4998,
              pageStart: 1582,
              pageEnd: 1589,
              hourFilter: 'all',
            },
            {
              id: 'commune-virginum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Virginum',
              titleEn: 'Common of Virgins',
              tome: 3,
              pdfStart: 4999,
              pdfEnd: 5020,
              pageStart: 1590,
              pageEnd: 1611,
              hourFilter: 'all',
            },
            {
              id: 'commune-sanctorum',
              partId: 'communia-et-appendix',
              chapterId: 'communia-sanctorum',
              titleLa: 'Commune Sanctorum et Sanctarum',
              titleEn: 'Common of Holy Men and Women (Religious, Mercy, Educators)',
              tome: 3,
              pdfStart: 5021,
              pdfEnd: 5090,
              pageStart: 1612,
              pageEnd: 1681,
              hourFilter: 'all',
            },
          ],
        },
        {
          id: 'officium-defunctorum',
          partId: 'communia-et-appendix',
          titleLa: 'Officium Defunctorum',
          titleEn: 'Office for the Dead',
          sections: [
            {
              id: 'defunctorum-all',
              partId: 'communia-et-appendix',
              chapterId: 'officium-defunctorum',
              titleLa: 'Officium Defunctorum Integrum',
              titleEn: 'Complete Office for the Dead (All Hours)',
              tome: 3,
              pdfStart: 5092,
              pdfEnd: 5124,
              pageStart: 1683,
              pageEnd: 1715,
              hourFilter: 'all',
            },
          ],
        },
        {
          id: 'appendix-liturgica',
          partId: 'communia-et-appendix',
          titleLa: 'Appendix',
          titleEn: 'Liturgical Appendix (Vigils, Blessings and Penitential Formulas)',
          sections: [
            // Each volume prints the vigils of its own seasons and saints; the third's (Ordinary Time I–XVII) stood in all four.
            {
              id: 'appendix-vigiliae',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Cantica et Evangelia ad Vigilias, Intercessiones et Formulæ',
              titleEn: 'Vigil Canticles and Gospels, Shorter Intercessions and Formulas',
              tome: 3,
              pdfStart: 5126,
              pdfEnd: 5175,
              pageStart: 1717,
              pageEnd: 1766,
              hourFilter: 'all',
            },
            {
              id: 'appendix-vigiliae-1',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Cantica et Evangelia ad Vigilias, Intercessiones et Formulæ — Tomus I',
              titleEn: 'Vigil Canticles and Gospels, Shorter Intercessions and Formulas — Volume I',
              tome: 1,
              pdfStart: 1319,
              pdfEnd: 1360,
              pageStart: 1319,
              pageEnd: 1360,
              hourFilter: 'all',
            },
            {
              id: 'appendix-vigiliae-2',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Cantica et Evangelia ad Vigilias, Intercessiones et Formulæ — Tomus II',
              titleEn: 'Vigil Canticles and Gospels, Shorter Intercessions and Formulas — Volume II',
              tome: 2,
              pdfStart: 3246,
              pdfEnd: 3309,
              pageStart: 1817,
              pageEnd: 1880,
              hourFilter: 'all',
            },
            {
              id: 'appendix-vigiliae-4',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Cantica et Evangelia ad Vigilias, Intercessiones et Formulæ — Tomus IV',
              titleEn: 'Vigil Canticles and Gospels, Shorter Intercessions and Formulas — Volume IV',
              tome: 4,
              pdfStart: 6976,
              pdfEnd: 7021,
              pageStart: 1705,
              pageEnd: 1750,
              hourFilter: 'all',
            },
            // What the other volumes have that the third has not, for a book of the whole year.
            {
              id: 'appendix-vigiliae-1-propria',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Vigiliæ — Tempus Adventus et Nativitatis',
              titleEn: 'Vigils — Advent and Christmas Time',
              tome: 1,
              pdfStart: 1319,
              pdfEnd: 1354,
              pageStart: 1319,
              pageEnd: 1354,
              hourFilter: 'all',
            },
            {
              id: 'appendix-vigiliae-2-propria',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Vigiliæ — Tempus Quadragesimæ et Paschale',
              titleEn: 'Vigils — Lent and Easter Time',
              tome: 2,
              pdfStart: 3246,
              pdfEnd: 3303,
              pageStart: 1817,
              pageEnd: 1874,
              hourFilter: 'all',
            },
            {
              id: 'appendix-vigiliae-4-propria',
              partId: 'communia-et-appendix',
              chapterId: 'appendix-liturgica',
              titleLa: 'Vigiliæ — Tempus per annum, hebdomadæ XVIII–XXXIV',
              titleEn: 'Vigils — Ordinary Time, Weeks XVIII–XXXIV',
              tome: 4,
              pdfStart: 6976,
              pdfEnd: 6997,
              pageStart: 1705,
              pageEnd: 1726,
              hourFilter: 'all',
            },
          ],
        },
      ],
    },
    // PART 9: APPENDIX OF TONES — built from the chant indexes, not from a
    // Liturgia Horarum page range, with its own starred folios.
    {
      id: 'appendix-tonorum',
      titleLa: 'Appendix Tonorum et Cantuum',
      titleEn: 'Appendix of Tones and Chants',
      description: 'The Venite in every tone but E, the ferial versicle and Benedicamus, and the Sunday, festal and seasonal melodies of the Ordinary’s hymns.',
      defaultIncludedInPsalter: true,
      chapters: [
        {
          id: 'appendix-tonorum-main',
          partId: 'appendix-tonorum',
          titleLa: 'Appendix Tonorum et Cantuum',
          titleEn: 'Appendix of Tones and Chants',
          sections: [
            {
              id: 'appendix-tonorum-all',
              partId: 'appendix-tonorum',
              chapterId: 'appendix-tonorum-main',
              titleLa: 'Toni et Cantus',
              titleEn: 'Tones and Chants',
              tome: 3,
              pdfStart: 0,
              pdfEnd: 0,
              pageStart: 1,
              pageEnd: 1,
              hourFilter: 'all',
            },
          ],
        },
      ],
    },
  ];

  const originals = new Map(catalog.flatMap(part => part.chapters.flatMap(chapter => chapter.sections.map(section => [section.id, section] as const))));
  const psalter = catalog.find(part => part.id === 'psalterium')!;
  for (const week of [1, 2, 3, 4]) {
    const chapter = psalter.chapters.find(chapter => chapter.id === `psalterium-w${week}`)!;
    for (let day = 0; day < 7; day++) {
      const complineId = day === 6 ? 'completorium-dom-v1' : day === 0 ? 'completorium-dom-v2' : `completorium-feria-${day + 1}`;
      const compline = originals.get(complineId)!;
      chapter.sections.push({ ...compline, id: `psalterium-w${week}-d${day}-compline`, titleEn: `Week ${ROMAN_WEEKS[week as 1 | 2 | 3 | 4]} ${PSALTER_DAYS.find(d => d.week === week && d.dayOfWeek === day)!.dayEn} — Compline` });
    }
    const sunday = originals.get(`psalterium-w${week === 4 ? 1 : week + 1}-d0-vespers1`)!;
    chapter.sections.push({ ...sunday, id: `psalterium-w${week}-d6-vespers`, titleEn: `Week ${ROMAN_WEEKS[week as 1 | 2 | 3 | 4]} Saturday — First Vespers of Sunday` });
  }

  continueAcrossChapters(catalog, allPages);

  const secMap = new Map<string, BookSection>();
  for (const part of catalog) {
    for (const ch of part.chapters) {
      for (const sec of ch.sections) {
        secMap.set(sec.id, sec);
      }
    }
  }
  cachedCatalog = catalog;
  cachedSectionMap = secMap;
  return catalog;
}

/**
 * A page the source crumbs for the next day may begin with the end of the day
 * before, when that day belongs to another chapter: tome 1, p. 988 begins with the
 * Immaculate Conception's last intercession, Pater noster and collect (Christmas
 * Time in this book), then «Die 9 decembris», Saint Juan Diego (the Saints). The
 * lines above the date go to the day before, which otherwise ended at its preces,
 * and not to the saint, whose Office of Readings began with them. One page in the
 * four volumes (December 2026); a section whose page opens with a heading is left alone.
 * Those lines had also kept the saint's tome 1 office from being seen as a repeat of
 * tome 4's, so the companion printed it twice.
 */
function continueAcrossChapters(catalog: BookPart[], allPages: RawLiturgiaPage[]): void {
  const byPdf = new Map(allPages.map((p) => [p.pdf, p]));
  const sections = catalog.flatMap((part) => part.chapters.flatMap((chapter) => chapter.sections));
  let moved = false;
  const opensWithHeading = (text: string) => /^(Die \d|Ad |Dominica|Feria|Sabbato|HYMNUS|Hebd)/i.test(text) || /^[\p{Lu} .,·—-]{6,}$/u.test(text);
  for (const section of sections) {
    if (section.startTop !== undefined || section.repeats || (section.hourFilter && section.hourFilter !== 'all')) continue;
    const page = byPdf.get(section.pdfStart);
    if (!page?.lines.length || opensWithHeading(page.lines[0].text.trim())) continue;
    const date = page.lines.find((line) => /^Die \d+ \p{L}+$/u.test(line.text.trim()));
    const before = sections.find((s) => s !== section && s.tome === section.tome && s.pdfEnd === section.pdfStart - 1 && s.endTop === undefined && !s.repeats);
    if (!date || !before) continue;
    before.pdfEnd = section.pdfStart;
    before.pageEnd = page.page ?? before.pageEnd;
    before.endTop = date.top;
    section.startTop = date.top;
    moved = true;
  }
  // A saint's office is judged a repeat of another volume's by its words: judge
  // again without the lines it no longer has (Saint Juan Diego is in tomes 1 and 4).
  if (moved) {
    const saints = catalog.find((part) => part.id === 'proprium-de-sanctis')?.chapters ?? [];
    for (const chapter of saints) for (const s of chapter.sections) { delete s.repeats; delete s.paschalForm; }
    markRepeatedSaintOffices(saints, allPages);
  }
}

export function getSectionById(sectionId: string): BookSection | undefined {
  if (!cachedSectionMap) {
    getBookCatalog();
  }
  return cachedSectionMap?.get(sectionId);
}

/**
 * Returns the canonical ordered list of section IDs for a complete Psalter Book
 * (Frontmatter -> Ordinary of the Liturgy of the Hours -> Introduction to the Psalter ->
 *  Weeks I–IV Full Days -> Night Prayer -> Complementary Psalmody),
 * avoiding duplicate inclusion of both `-all` and individual hour sub-slices.
 */
export function getDefaultBookSectionIds(): string[] {
  const catalog = getBookCatalog();
  const ids: string[] = [
    'praenotanda-frontispiece',
    'ordinarium-all',
    'psalterium-intro-norma',
  ];
  for (const part of catalog) {
    if (part.id === 'psalterium') {
      for (const ch of part.chapters) {
        for (const sec of ch.sections) {
          if (sec.id.endsWith('-all')) {
            ids.push(sec.id);
          }
        }
      }
    }
  }
  ids.push('completorium-all', 'complementaris-all', 'appendix-tonorum-all');
  return ids;
}

/**
 * Returns the standard Roman Rite liturgical book edition presets for the Book Builder:
 * - Four-Week Psalter (Psalterium)
 * - Diurnale (Horæ Diurnæ / Day Hours — omits Office of Readings)
 * - Lauds, Vespers & Compline (Morning, Evening & Night Prayer)
 * - Night Prayer (Completorium)
 * - Liturgia Horarum Volumes I–IV (Advent & Christmas, Lent & Easter, Ordinary Time I–XVII, Ordinary Time XVIII–XXXIV)
 */
export function getBookEditionPresets(catalogInput?: BookPart[]): BookEditionPreset[] {
  const catalog = catalogInput && catalogInput.length > 0 ? catalogInput : getBookCatalog();
  return buildBookEditionPresets(catalog);
}



