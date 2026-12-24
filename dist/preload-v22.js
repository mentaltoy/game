// Encoded asset sizes. The game signals each file after loading or parsing
// it, including cache hits. No extra network requests are needed for totals.
export const ASSET_BYTES = {
  'interior.png': 1959904,
  'walk-approved-v4.png': 1116826,
  'turn-painted-v4.png': 926993,
  'walk-bridges-v4.png': 1116595,
  'walk-completion-v4.png': 968789,
  'walk-bridges-v5-arms.png': 1033414,
  'walk-completion-v5-arms.png': 946815,
  'walk-start-v5-arms.png': 900001,
  'device-hidden-v6.png': 2132846,
  'run-painted-v10.png': 1876537,
  'run-device-hidden-v10.png': 300275,
  'run-transitions-v9.png': 262278,
  'run-transitions-device-hidden-v9.png': 72320,
  'stair-up-v14.png': 2546501,
  'stair-transitions-v14.png': 975415,
  'stair-down-v15.png': 1891872,
  'stair-links-v15.png': 1857300,
  'stair-run-up-v17.png': 2298074,
  'stair-run-down-v16.png': 2020427,
  'stair-run-stop-v17.png': 2090553,
  'stair-flight-v18.png': 596949,
  'tunnel-v19.png': 2436443,
  'threshold-v19.png': 1167460,
  'jump-v19.png': 1282787,
  'slide-v22.png': 2520297,
  'chemistry-v23.png': 2037326,
  'fall-v23.png': 826256,
  'radio-v23.png': 2334915,
  'plant-v23.png': 856650,
  'stair-up-v14.json': 23648,
  'stair-transitions-v14.json': 10495,
  'stair-down-v15.json': 9847,
  'stair-run-v17.json': 6648,
  'valley-v20.webp': 314814,
  'canopy-v20.webp': 347390,
  'fronds-v20.webp': 387060,
};

export function createPreload(loading, paths, preparation = 0) {
  const track = loading.querySelector?.('.launch-track');
  if (!track) return { loaded() {}, async prepared() {}, async finish() { loading.hidden = true; } };

  const label = loading.querySelector('.launch-percent');
  const status = loading.querySelector('.launch-status');
  const pending = new Set(paths);
  const bytes = path => ASSET_BYTES[path.split('/').pop()];
  // For a new set of files without sizes, count complete files instead.
  const weight = [...pending].every(bytes) ? bytes : () => 1;
  const download = preparation ? 80 : 100;
  let total = 0, ready = 0, last = 0, completed = 0;
  for (const path of pending) total += weight(path);

  function show(percent) {
    if (percent <= last) return;
    track.style.setProperty('--ready', percent + '%');
    track.setAttribute('aria-valuenow', String(percent));
    label.textContent = percent + '%';
    // Avoid announcing a queue of rapidly changing numbers on fast loads.
    if (Math.floor(percent / 25) > Math.floor(last / 25)) {
      status.textContent = 'Caricamento di island ' + percent + '%';
    }
    last = percent;
  }

  return {
    loaded(path) {
      if (!pending.delete(path)) return;
      ready += weight(path);
      show(Math.min(99, Math.floor(download * ready / total)));
    },
    async prepared(weight = 0) {
      // The final fifth follows actual frame preparation, including on
      // warm starts. Let the browser paint before the next heavy task.
      if (pending.size || !preparation) return;
      completed += weight;
      show(Math.min(99, download + Math.floor(19 * completed / preparation)));
      if (globalThis.document?.hidden || !globalThis.requestAnimationFrame) return;
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 100);
        requestAnimationFrame(() => { clearTimeout(timer); setTimeout(resolve, 0); });
      });
    },
    async finish() {
      // Only the first rendered frame can complete the last percent.
      show(100);
      loading.classList.add('is-ready');
      const transitions = loading.getAnimations?.() ?? [];
      await Promise.allSettled(transitions.map(animation => animation.finished));
      loading.hidden = true;
    },
  };
}
