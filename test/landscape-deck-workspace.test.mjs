import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../apps/client/src/landscape-shell.css',import.meta.url),'utf8');
const app=readFileSync(new URL('../apps/client/src/App.tsx',import.meta.url),'utf8');
const patch=css.slice(css.indexOf('/* Card collection and deck-making'));
test('all deck pages are full-height game screens, not a scrolling browser document',()=>{
  assert.match(patch,/html,body\{overscroll-behavior:none\}/);
  assert.match(patch,/#root\{height:100dvh;min-height:0;overflow:hidden\}/);
  assert.match(patch,/screen-content:has\(>\.deck-workspace\),[\s\S]*?screen-content:has\(>\.card-browser\)\{overflow:hidden\}/);
  assert.match(patch,/\.deck-workspace\{[\s\S]*?flex:1 1 0%;min-height:0;min-width:0;overflow:hidden/);
});
test('deck browsing uses pages while live deck rows retain contained scrolling',()=>{
  const integrated=readFileSync(new URL('../apps/client/src/integrated-ui.css',import.meta.url),'utf8');
  const editor=app.slice(app.indexOf('function DeckEditorView'),app.indexOf('export type DeckScreen'));
  assert.match(editor,/deckRows\.map/);
  assert.match(editor,/<CollectionBook size=\{size\} cards=\{bookPage.current\?\.items\?\?\[\]\} paging=/);
  assert.match(editor,/groupedCollection\(/);
  assert.doesNotMatch(editor,/<CollectionBook[^>]+continuous/);
  assert.match(integrated,/\.deck-list-scroll\{overflow:auto;overscroll-behavior:contain/);
  assert.match(integrated,/\.deck-builder \.book-with-tabs \.collection-book \{ overflow:hidden/);
  const picker=readFileSync(new URL('../apps/client/src/PreviewPlay.tsx',import.meta.url),'utf8');
  assert.match(picker,/collectionPage\(saved,deckPage,pageSize\)/);
});
