/**
 * A text in its editing box, in the paragraphs and lines the page has. A box of
 * plain text showed a paragraph's end as a whole empty line, let a verse's second
 * line begin at the margin and had the red signs black. What is typed is read back
 * as the plain lines it is kept in.
 */
const GAP = /\n[ \t]*\n\s*/;
const SIGN = /[*†]|[℣℟]\.?/g;

/** Tags closed within the piece: a piece that is not cannot stand in a box of its own. */
const whole = (html: string) => {
  let depth = 0;
  for (const [, close] of html.matchAll(/<(\/?)(?!br\b)[a-z][^>]*>/gi)) if ((depth += close ? -1 : 1) < 0) return false;
  return depth === 0;
};

const signs = (html: string) => html.split(/(<[^>]*>)/)
  .map(part => (part.startsWith('<') ? part : part.replace(SIGN, '<span class="edit-sign">$&</span>'))).join('');

/** Null where the text is one line, or is marked across its lines: it is then edited as it stands. */
export function toEditHtml(text: string): string | null {
  if (!text.includes('\n') || /<(?:div|p|br)\b/i.test(text)) return null;
  const paragraphs = text.split(GAP).map(p => p.split('\n'));
  if (!paragraphs.flat().every(whole)) return null;
  return paragraphs.map(lines => `<div class="edit-paragraph">${lines.map(line => `<div class="edit-line">${signs(line) || '<br>'}</div>`).join('')}</div>`).join('');
}

/** The lines of a box made by `toEditHtml`, however it has been typed in since. */
export function fromEditBox(box: Element): string {
  const paragraphs: string[] = [];
  const read = (element: Element, lines: string[]) => {
    let loose = '';
    const end = () => { if (loose) lines.push(loose); loose = ''; };
    for (const node of element.childNodes) {
      if (node.nodeName === 'DIV') { end(); if ([...node.childNodes].some(n => n.nodeName === 'DIV')) read(node as Element, lines); else lines.push(lineOf(node as Element)); }
      else loose += node.nodeType === 1 ? lineOf(node as Element, true) : escapeText(node.textContent ?? '');
    }
    end();
  };
  const loose: string[] = [];
  const flush = () => { if (loose.length) paragraphs.push(loose.splice(0).join('\n')); };
  for (const child of box.childNodes) {
    if (child.nodeName === 'DIV' && (child as Element).classList.contains('edit-paragraph')) {
      flush();
      const lines: string[] = [];
      read(child as Element, lines);
      paragraphs.push(lines.join('\n'));
    } else if (child.nodeName === 'DIV') loose.push(lineOf(child as Element));
    else loose.push(child.nodeType === 1 ? lineOf(child as Element, true) : escapeText(child.textContent ?? ''));
  }
  flush();
  return paragraphs.join('\n\n');
}

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');

function lineOf(element: Element, itself = false): string {
  const copy = element.cloneNode(true) as Element;
  for (const sign of copy.querySelectorAll('.edit-sign')) sign.replaceWith(...sign.childNodes);
  if (itself && copy.classList.contains('edit-sign')) return copy.innerHTML;
  const html = itself ? copy.outerHTML : copy.innerHTML;
  return html.replace(/<br\s*\/?>$/i, '').replace(/<br\s*\/?>/gi, '\n');
}
