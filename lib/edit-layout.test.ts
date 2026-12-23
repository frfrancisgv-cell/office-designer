import assert from 'node:assert/strict';
import test from 'node:test';
import { toEditHtml } from './edit-layout';

test('a text is edited in the paragraphs and lines the page has, its signs red', () => {
  assert.equal(toEditHtml('a *\nb\n\nc'),
    '<div class="edit-paragraph"><div class="edit-line">a <span class="edit-sign">*</span></div><div class="edit-line">b</div></div>'
    + '<div class="edit-paragraph"><div class="edit-line">c</div></div>');
  assert.equal(toEditHtml('one line'), null);
  assert.equal(toEditHtml('<i>over\ntwo lines</i>'), null, 'a tag is never cut');
});
