import {escape} from './board-cards.mjs?v=0.18.12';
import {boardOperators} from './board-filters.mjs?v=0.18.12';

export function createFilterPicker(field, {selector, normalize, limit = Infinity}) {
 const list = field?.querySelector?.(selector);
 let layout = '';
 const selected = () => [...(list?.querySelectorAll('input:checked') || [])].map(input => input.value);
 function set(available, checked = selected()) {
  if (!list) return;
  const names = normalize([...checked, ...available]);
  field.hidden = names.length === 0;
  const next = names.map(name => `<label><input type="checkbox" value="${escape(name)}"><span>${escape(name)}</span></label>`).join('');
  const active = field.ownerDocument?.activeElement;
  const focus = active && list.contains(active) ? active.value : null;
  const changed = next !== layout;
  if (changed) list.innerHTML = layout = next;
  const values = new Set(checked);
  for (const input of list.querySelectorAll('input')) {
   input.checked = values.has(input.value);
   input.disabled = !input.checked && values.size >= limit;
   if (changed && focus === input.value) input.focus({preventScroll:true});
  }
 }
 return {selected, set};
}

export const createOperatorPicker = field => createFilterPicker(field, {
 selector:'.board-operator-options', normalize:boardOperators,
});
