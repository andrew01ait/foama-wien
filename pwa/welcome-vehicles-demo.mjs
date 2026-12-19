const duration = 7900;
const cap = value => Math.max(0, Math.min(1, value));
const ease = value => value * value * (3 - 2 * value);
const atStop = stop => (stop - .5) * 12.5;

function drive(time, stops) {
  for (let i = 1; i < stops.length; i++) {
    const [end, to] = stops[i];
    const [start, from] = stops[i - 1];
    if (time <= end) return atStop(from + (to - from) * ease(cap((time - start) / (end - start))));
  }
  return atStop(stops.at(-1)[1]);
}

const leadingStops = [[0, 4], [1350, 5], [2570, 6], [3220, 6], [4550, 7], [5550, 8]];
const incomingStops = [[1250, 2], [2150, 2], [3250, 3], [4650, 4], [6010, 5], [7500, 6]];

export function vehicleScene(time) {
  return {
    leading: { position: drive(time, leadingStops), opacity: 1 - cap((time - 5120) / 650) },
    incoming: { position: drive(time, incomingStops), opacity: cap((time - 1250) / 650) }
  };
}

export function mountVehicleScene({ track, controls, doc, view }) {
  const button = controls?.querySelector('button');
  const leading = track?.querySelector('.welcome-demo-bus:not(.welcome-demo-bus-incoming)');
  const incoming = track?.querySelector('.welcome-demo-bus-incoming');
  if (!button || !leading || !incoming || !view.IntersectionObserver || !view.matchMedia) return;
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, paused = false, last = null, elapsed = 0, raf = null;
  const done = () => elapsed >= duration;
  const canPlay = () => visible && !doc.hidden && !motion.matches && !paused && !done();
  const paint = () => {
    const state = vehicleScene(elapsed);
    for (const [marker, pose] of [[leading, state.leading], [incoming, state.incoming]]) {
      marker.style.setProperty('--bus-position', pose.position + '%');
      marker.style.setProperty('--bus-opacity', pose.opacity);
    }
  };
  const buttonLabel = () => { button.textContent = done() ? 'Beispiel wiederholen' : paused ? 'Animation fortsetzen' : 'Animation pausieren'; };
  const stop = () => {
    if (raf !== null) view.cancelAnimationFrame(raf);
    raf = null;
    last = null;
  };
  const tick = time => {
    raf = null;
    if (!canPlay()) { stop(); return; }
    if (last !== null) elapsed = Math.min(duration, elapsed + (time - last));
    last = time;
    paint();
    if (done()) { stop(); buttonLabel(); }
    else raf = view.requestAnimationFrame(tick);
  };
  const update = () => {
    if (canPlay()) {
      if (raf === null) raf = view.requestAnimationFrame(tick);
    } else stop();
  };
  const applyMotion = () => {
    const animated = !motion.matches;
    track.classList.toggle('is-vehicle-scene', animated);
    controls.hidden = !animated;
    if (animated) paint();
    buttonLabel();
    update();
  };
  button.addEventListener('click', () => {
    if (done()) { elapsed = 0; paused = false; paint(); }
    else paused = !paused;
    buttonLabel();
    update();
  });
  const observer = new view.IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .45;
    update();
  }, { threshold: [0, .45] });
  observer.observe(track);
  doc.addEventListener('visibilitychange', update);
  motion.addEventListener?.('change', applyMotion);
  applyMotion();
}

if (typeof document !== 'undefined') {
  const demo = document.querySelector('.foama-trip-demo');
  const track = document.querySelector('.welcome-demo-track');
  mountVehicleScene({ track, controls: demo, doc: document, view: window });

  // Preserve the prior line draw independently from vehicle playback.
  if (track && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    track.classList.add('can-trace');
    const observer = new IntersectionObserver(([entry]) => {
      track.classList.toggle('is-tracing', entry.isIntersecting && entry.intersectionRatio >= .45);
    }, { threshold: [0, .45] });
    observer.observe(track);
  }
}
