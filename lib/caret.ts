/**
 * Where in a text being edited a click on its printed form fell. The two are
 * laid out differently (columns, labels, quotation marks), so the place is found
 * again by its letters, not by its position on the page.
 */
const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

export interface ClickedPlace { before: number; next: string }

/** The place of `at` among the letters of the text around it. */
export function placeOf(before: string, after: string): ClickedPlace {
  return { before: letters(before).length, next: letters(after).slice(0, 16) };
}

/** That place in another form of the text, as an index into it. */
export function findPlace(text: string, place: ClickedPlace): number {
  const at: number[] = [];
  let plain = '';
  for (let i = 0; i < text.length; i++) if (/[\p{L}\p{N}]/u.test(text[i])) { at.push(i); plain += text[i]; }
  let best = -1;
  for (let k = plain.indexOf(place.next); place.next && k >= 0; k = plain.indexOf(place.next, k + 1)) {
    if (best < 0 || Math.abs(k - place.before) < Math.abs(best - place.before)) best = k;
  }
  return best < 0 ? text.length : at[best] ?? text.length;
}

const textAround = (root: Node, node: Node, offset: number): [string, string] => {
  const before = document.createRange(), after = document.createRange();
  before.selectNodeContents(root); before.setEnd(node, offset);
  after.selectNodeContents(root); after.setStart(node, offset);
  return [before.toString(), after.toString()];
};

export function clickedPlace(root: Element, x: number, y: number): ClickedPlace | null {
  const range = document.caretRangeFromPoint?.(x, y);
  if (!range || !root.contains(range.startContainer) || range.startContainer.parentElement?.closest('svg')) return null;
  // Of two languages side by side, the one clicked.
  const own = range.startContainer.parentElement?.closest('[lang]');
  return placeOf(...textAround(own && root.contains(own) ? own : root, range.startContainer, range.startOffset));
}

/** Puts the cursor there, in whichever of the block's texts has the words. */
export function placeCaret(root: Element, place: ClickedPlace): void {
  for (const box of root.querySelectorAll<HTMLElement>('[contenteditable]')) {
    let left = findPlace(box.textContent ?? '', place);
    if (left >= (box.textContent ?? '').length) continue;
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.textContent!.length;
      if (left < length) {
        box.focus({ preventScroll: true });
        window.getSelection()?.collapse(node, left);
        return;
      }
      left -= length;
    }
  }
}
