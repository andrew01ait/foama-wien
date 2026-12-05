export function mountAppMasthead(header) {
 if (!header) return;
 const root = header.ownerDocument.documentElement;
 const measure = () => {
  const height = Math.ceil(header.getBoundingClientRect().height);
  root.style.setProperty('--app-masthead-height', height + 'px');
 };
 measure();
 if (typeof ResizeObserver === 'function') {
  new ResizeObserver(measure).observe(header, {box:'border-box'});
 }
}
