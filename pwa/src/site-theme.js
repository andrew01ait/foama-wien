// Loaded before the styles on the public pages so the saved theme is applied
// on the first paint, including when a page is opened directly.
(() => {
 const settingsKey = 'foama.settings.v1';
 const system = window.matchMedia?.('(prefers-color-scheme: dark)');

 function applyTheme() {
  let preference;
  try { preference = JSON.parse(window.localStorage.getItem(settingsKey))?.theme; } catch {}
  const retro = preference === 'stadtplan';
  const dark = preference === 'dark' || (!retro && preference !== 'light' && system?.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  if (retro) root.dataset.appStyle = 'stadtplan';
  else delete root.dataset.appStyle;
  root.style.colorScheme = root.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
   retro ? '#f2ead7' : dark ? '#0e2538' : '#edf4f7');
 }

 applyTheme();
 if (system?.addEventListener) system.addEventListener('change',applyTheme);
 else system?.addListener?.(applyTheme);
 window.addEventListener('pageshow',applyTheme);
 window.addEventListener('storage',event => {
  if (event.key === settingsKey || event.key === null) applyTheme();
 });
})();
