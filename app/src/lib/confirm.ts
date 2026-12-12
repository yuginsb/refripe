import { Alert, Platform } from 'react-native';

// Dialogs. Web: a ReFripe-styled dialog drawn by <DialogHost /> (mounted once in the root layout);
// the browser's grey window.confirm only if no host is mounted. iOS / Android: the system alert.

export interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  /** Main button label; `cancel` null = a single button (information). */
  ok: string;
  cancel: string | null;
  destructive: boolean;
  resolve: (ok: boolean) => void;
}

type Listener = (queue: DialogRequest[]) => void;
let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l(queue));

/** Used by DialogHost. */
export function subscribeDialogs(l: Listener): () => void {
  listeners.add(l);
  l(queue);
  return () => { listeners.delete(l); };
}

/** Used by DialogHost when a button is pressed. */
export function closeDialog(id: number, ok: boolean): void {
  const d = queue.find((x) => x.id === id);
  queue = queue.filter((x) => x.id !== id);
  emit();
  d?.resolve(ok);
}

function show(req: Omit<DialogRequest, 'id' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    queue = [...queue, { ...req, id: nextId++, resolve }];
    emit();
  });
}

/** Yes/no confirmation. */
export function confirm(title: string, message: string, ok = 'Confirmer', destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (listeners.size) return show({ title, message, ok, cancel: 'Annuler', destructive });
    // eslint-disable-next-line no-alert
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

/** Information message (errors) on every platform. */
export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (listeners.size) { void show({ title, message, ok: 'OK', cancel: null, destructive: false }); return; }
    // eslint-disable-next-line no-alert
    if (typeof window !== 'undefined') window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}
