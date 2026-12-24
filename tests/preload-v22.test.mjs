import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { ASSET_BYTES, createPreload } from '../dist/preload-v22.js';

function screen() {
  const elements = {
    '.launch-track': {
      style: { setProperty(key, value) { this[key] = value; } },
      setAttribute(key, value) { this[key] = value; },
    },
    '.launch-percent': { textContent: '0%' },
    '.launch-status': { textContent: 'Caricamento di island' },
  };
  return {
    hidden: false,
    classList: new Set(),
    querySelector: name => elements[name],
    check(percent) {
      assert.equal(elements['.launch-percent'].textContent, percent + '%');
      if (percent) {
        assert.equal(elements['.launch-track']['aria-valuenow'], String(percent));
        assert.equal(elements['.launch-track'].style['--ready'], percent + '%');
      }
    },
  };
}

test('launch uses actual file sizes and shows the initial value before JS starts', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(html, /aria-valuenow="0"/);
  assert.match(html, /class="launch-percent"[^>]*>0%/);
  const sw = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8');
  const art = runInNewContext(sw + '\nartwork', { self: { addEventListener() {} } });
  assert.deepEqual(new Set(art), new Set(Object.keys(ASSET_BYTES).map(file => '/assets/' + file)));
  for (const [file, bytes] of Object.entries(ASSET_BYTES)) {
    assert.equal(statSync(new URL('../dist/assets/' + file, import.meta.url)).size, bytes, file);
  }
});

test('out-of-order and repeated completions count once, 100% waits for the rendered scene', async () => {
  const ui = screen();
  const a = 'assets/interior.png', b = 'assets/stair-down-v15.json', c = 'assets/valley-v20.webp';
  const preload = createPreload(ui, [a, b, c, a]);
  ui.check(0);
  preload.loaded(c);
  preload.loaded(c);
  preload.loaded('assets/other.png');
  ui.check(13);
  preload.loaded(a);
  ui.check(99);
  preload.loaded(b);
  ui.check(99);
  assert.equal(ui.hidden, false);
  let resolve;
  const finished = new Promise(done => { resolve = done; });
  ui.getAnimations = () => [{ finished }];
  const fade = preload.finish();
  ui.check(100);
  assert.equal(ui.hidden, false);
  assert.equal(ui.querySelector('.launch-status').textContent, 'Caricamento di island 100%');
  resolve();
  await fade;
  assert.equal(ui.hidden, true);
});

test('new assets use file counts, reduced motion and the study need no animation events', async () => {
  const ui = screen();
  const preload = createPreload(ui, ['assets/other.png', 'assets/interior.png']);
  preload.loaded('assets/interior.png');
  ui.check(50);
  preload.loaded('assets/other.png');
  await preload.finish();
  ui.check(100);
  assert.equal(ui.hidden, true);
  const study = { hidden: false };
  await createPreload(study, []).finish();
  assert.equal(study.hidden, true);
});

test('frame preparation counts only completed stages and reserves 100 for the first scene', async () => {
  const ui = screen(), file = 'assets/interior.png';
  const preload = createPreload(ui, [file], 19);
  await preload.prepared(10);
  ui.check(0);
  preload.loaded(file);
  ui.check(80);
  for (const [work, percent] of [[6,86],[4,90],[1,91],[1,92],[1,93],[5,98],[1,99]]) {
    await preload.prepared(work);
    ui.check(percent);
  }
  assert.equal(ui.hidden, false);
  await preload.finish();
  ui.check(100);
});
