const demo = document.querySelector('.foama-trip-demo');
const track = document.querySelector('.welcome-demo-track');
if (demo && track) {
  const button = demo.querySelector('button');
  const status = demo.querySelector('[role=status]');
  let stop = 4;
  track.classList.add('is-interactive');
  demo.hidden = false;
  button.addEventListener('click', () => {
    stop = stop === 8 ? 4 : stop + 1;
    track.style.setProperty('--demo-position', ((stop - .5) * 12.5) + '%');
    status.textContent = stop === 6 ? 'Beispiel: Bus an deiner Haltestelle.' : 'Beispiel: Bus bei Halt ' + stop + ' von 8.';
    button.textContent = stop === 8 ? 'Beispiel neu starten' : 'Zum nächsten Halt';
  });
}

// View-timeline support and initial scroll position vary in mobile browsers.
if (track && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  track.classList.add('can-trace');
  const observer = new IntersectionObserver(([entry]) => {
    track.classList.toggle('is-tracing', entry.isIntersecting && entry.intersectionRatio >= .45);
  }, {threshold:[0,.45]});
  observer.observe(track);
}
