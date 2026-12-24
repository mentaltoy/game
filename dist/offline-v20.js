// On the first visit let the worker take control before requesting images.
// On later visits the game can start immediately, including without a signal.
export async function prepareOffline() {
  let workers;
  try { workers = globalThis.navigator?.serviceWorker; } catch { return; }
  if (!workers || workers.controller) return;
  await new Promise(resolve => {
    let installing, done = false;
    const finish = () => {
      done = true;
      clearTimeout(timer);
      workers.removeEventListener('controllerchange', finish);
      installing?.removeEventListener('statechange', check);
      resolve();
    };
    const check = () => {
      if (workers.controller || installing?.state === 'redundant') finish();
    };
    const timer = setTimeout(finish, 10000);
    workers.addEventListener('controllerchange', finish);
    workers.register('/sw.js', { updateViaCache: 'none' }).then(registration => {
      if (done) return;
      installing = registration.installing;
      installing?.addEventListener('statechange', check);
      check();
    }).catch(finish);
  }).catch(() => {}); // Storage can be disabled. Play online in that case.
}
