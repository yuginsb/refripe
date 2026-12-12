// ReFripe-styled dialog for confirm() / notify() on the web (colours of the theme, buttons of the app).
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { closeDialog, subscribeDialogs, type DialogRequest } from '@/lib/confirm';
import { useTheme } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

import { Button } from './Button';
import { Text } from './Text';

export function DialogHost() {
  const { c } = useTheme();
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  useEffect(() => subscribeDialogs(setQueue), []);
  const d = queue[0];

  // Keyboard: Entrée = main button, Échap = cancel.
  useEffect(() => {
    if (!d || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeDialog(d.id, false); }
      if (e.key === 'Enter') { e.preventDefault(); closeDialog(d.id, true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [d]);

  if (!d) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => closeDialog(d.id, false)}>
      <Pressable accessibilityLabel="Fermer" onPress={() => closeDialog(d.id, false)} style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
        <Pressable accessibilityRole={'alertdialog' as never} onPress={() => {}} style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]} testID="dialog">
          <Text variant="headline">{d.title}</Text>
          {d.message ? <Text variant="callout" tone="dim">{d.message}</Text> : null}
          <View style={styles.actions}>
            {d.cancel ? (
              <Button testID="dialog.cancel" title={d.cancel} kind="secondary" onPress={() => closeDialog(d.id, false)} style={{ flex: 1 }} />
            ) : null}
            <Button testID="dialog.ok" title={d.ok} kind={d.destructive ? 'danger' : 'primary'} onPress={() => closeDialog(d.id, true)} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
