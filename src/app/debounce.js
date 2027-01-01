// Delays work that is asked for in quick succession, such as during pinching.

/** Runs run at once. Asked again within quiet ms, then only after it rests that long, but at most every atMost ms. */
export function debounce(run, quiet, atMost) {
  let timer;
  let requested = -Infinity;
  let done = -Infinity;
  const runNow = () => {
    done = Date.now();
    run();
  };
  return () => {
    const now = Date.now();
    const busy = now - requested < quiet;
    requested = now;
    clearTimeout(timer);
    if (!busy) return void runNow();
    timer = setTimeout(runNow, Math.max(0, Math.min(quiet, done + atMost - now)));
  };
}
