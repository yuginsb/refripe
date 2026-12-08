// « Vendre » pressed again (bottom tab or top bar) while the sell screen shows the « published »
// confirmation: start a new listing instead of doing nothing.
type Listener = () => void;
const listeners = new Set<Listener>();

export function requestNewSale() {
  listeners.forEach((l) => l());
}

export function onNewSaleRequest(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
