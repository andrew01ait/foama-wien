export const JOURNEY_DISPLAY_KEY = 'foama.journeyDisplay.v1';

function storedDisplay(storage) {
  try {
    return storage.getItem(JOURNEY_DISPLAY_KEY) === 'timeline' ? 'timeline' : 'standard';
  } catch {
    return 'standard';
  }
}

function localStore() {
  try { return window.localStorage; } catch { return null; }
}

export function mountJourneyDisplay(choices, {storage = localStore(), onChange = () => {}} = {}) {
  let value = storedDisplay(storage);
  const buttons = [...choices.querySelectorAll('button[data-journey-display-choice]')];

  function paint() {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.journeyDisplayChoice === value));
    }
  }
  function select(next) {
    if (value === next) return;
    value = next;
    paint();
    onChange(value);
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const next = button.dataset.journeyDisplayChoice;
      try { storage.setItem(JOURNEY_DISPLAY_KEY, next); } catch { /* Use the selection for this page. */ }
      select(next);
    });
  }
  function refreshPreference() {
    select(storedDisplay(storage));
  }
  window.addEventListener('storage', event => {
    if (event.key === JOURNEY_DISPLAY_KEY || event.key === null) refreshPreference();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshPreference();
  });
  paint();

  return {
    get value() { return value; },
  };
}
