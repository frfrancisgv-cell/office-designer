import type { PsalterBlock, StyleElementKey } from './types';

/**
 * Which typographic style a block is set in. Shared by the PDF and the page
 * preview, so the preview shows what the book will print: a versicle and the
 * Pater noster are set as prayers, not as red capital headings.
 */
export function blockStyleKey(block: PsalterBlock): StyleElementKey {
  switch (block.type) {
    case 'day-heading':
    case 'part-title':
    case 'chapter-title':
      return 'dayHeading';
    case 'hour-heading':
      return 'hourHeading';
    case 'section-heading':
      return 'sectionHeading';
    case 'rubric':
      return 'rubric';
    case 'psalm-heading':
    case 'psalm-part':
      return 'psalmHeading';
    case 'psalm-subtitle':
      return 'psalmSubtitle';
    case 'psalm-quote':
      return 'psalmQuote';
    case 'invitatory-antiphon':
    case 'psalm-antiphon':
    case 'gospel-canticle-antiphon':
      return 'antiphon';
    case 'psalm':
    case 'canticle':
    case 'gospel-canticle':
    case 'te-deum':
    case 'hymn':
      return 'psalmBody';
    case 'reading':
    case 'prose':
      return 'readingBody';
    case 'responsory':
      return 'responsory';
    case 'preces':
      return 'preces';
    case 'collect':
    case 'versicle':
    case 'pater-noster':
      return 'collect';
    default:
      return 'readingBody';
  }
}
