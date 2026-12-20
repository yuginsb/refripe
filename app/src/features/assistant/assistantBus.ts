// Ouvrir l'assistant depuis n'importe où (le bouton « Une question ? » du pied de page) : la bulle
// flottante (AssistantLauncher) écoute et ouvre son panneau, ou la page /assistant sur téléphone.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onOpenAssistant(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function openAssistant() {
  listeners.forEach((l) => l());
}
