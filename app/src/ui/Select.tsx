import { useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

export interface SelectOption<T extends string> { value: T; label: string }

/** Drop-down list: a field that opens a list sheet (search when the list is long). Works on iOS, Android and web. */
export function Select<T extends string>({
  label, value, options, onChange, placeholder = 'Choisir', disabled, testID, pill = false,
}: {
  label: string; value: T | null; options: SelectOption<T>[]; onChange: (v: T) => void;
  placeholder?: string; disabled?: boolean; testID?: string;
  /** Compact rounded button (« Trier par ⌄ ») instead of a form field; the label goes inside. */
  pill?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  // Pill: the list drops down right under the button (anchored to its position on screen).
  type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };
  const trigger = useRef<Measurable | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const openPill = () => {
    const node = trigger.current;
    if (!node) { setOpen(true); return; }
    node.measureInWindow((x: number, y: number, w: number, h: number) => { setAnchor({ x, y, w, h }); setOpen(true); });
  };
  const [q, setQ] = useState('');
  const current = options.find((o) => o.value === value);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = useMemo(() => (q ? options.filter((o) => norm(o.label).includes(norm(q))) : options), [q, options]);

  return (
    <View style={{ gap: 6 }}>
      {label && !pill ? <Text variant="subheadline" tone="dim">{label}</Text> : null}
      {pill ? (
        <Pressable
          ref={trigger as never}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${label} : ${current?.label ?? placeholder}`}
          accessibilityState={{ expanded: open }}
          onPress={openPill}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.pill, { borderColor: c.lineStrong, backgroundColor: hovered ? c.paperDim : c.card, opacity: pressed ? 0.8 : 1 }]}>
          <Text variant="callout" style={{ fontFamily: fonts.medium }} numberOfLines={1}>{label}</Text>
          <Icon name="chevron-down" size={16} color={c.text} />
        </Pressable>
      ) : (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label || 'Choix'} : ${current?.label ?? placeholder}`}
        accessibilityState={{ disabled: !!disabled, expanded: open }}
        onPress={disabled ? undefined : () => { setQ(''); setOpen(true); }}
        style={({ pressed }) => [styles.field, { backgroundColor: c.paperDim, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
        <Text variant="body" tone={current ? 'default' : 'dim'} style={{ flex: 1 }} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        <Icon name="chevron-down" size={18} color={c.textDim} />
      </Pressable>
      )}

      {pill ? (
        <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityLabel="Fermer" />
          <View style={[styles.drop, { backgroundColor: c.card, borderColor: c.lineStrong },
            anchor ? { top: anchor.y + anchor.h + 6, left: Math.max(8, anchor.x + anchor.w - 230) } : { top: 80, right: 16 }]}>
            {options.map((item) => {
              const on = item.value === value;
              return (
                <Pressable
                  key={item.value}
                  testID={testID ? `${testID}.${item.value}` : undefined}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => { onChange(item.value); setOpen(false); }}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.dropRow, { backgroundColor: hovered ? c.paperDim : 'transparent' }]}>
                  <Text variant="callout" style={{ flex: 1, color: on ? c.accentText : c.text, fontFamily: on ? fonts.medium : fonts.regular }}>{item.label}</Text>
                  {on ? <Icon name="checkmark" size={18} color={c.accentText} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Modal>
      ) : (
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.scrim, { backgroundColor: c.scrim }]} onPress={() => setOpen(false)} accessibilityLabel="Fermer" />
        {/* Feuille collée au bas de l'écran, centrée (largeur max 560) : même rendu sur téléphone et grand écran. */}
        <View pointerEvents="box-none" style={styles.sheetWrap}>
        <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.head}>
            <Text variant="headline">{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => setOpen(false)} style={styles.close}>
              <Icon name="close" size={22} />
            </Pressable>
          </View>
          {options.length > 8 ? (
            <View style={[styles.search, { backgroundColor: c.paperDim }]}>
              <Icon name="search" size={18} color={c.textDim} />
              <TextInput value={q} onChangeText={setQ} placeholder="Rechercher"
                // Computer (web with a mouse): type right away. Touch screens keep the list visible, no keyboard.
                autoFocus={Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches} placeholderTextColor={c.textDim}
                style={[styles.searchInput, { color: c.text, fontFamily: fonts.regular }, { outlineStyle: 'none' } as object]} />
            </View>
          ) : null}
          <FlatList
            data={shown}
            keyExtractor={(o) => o.value}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 420 }}
            renderItem={({ item }) => {
              const on = item.value === value;
              return (
                <Pressable
                  testID={testID ? `${testID}.${item.value}` : undefined}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => { onChange(item.value); setOpen(false); }}
                  style={({ pressed }) => [styles.row, { borderBottomColor: c.line, backgroundColor: pressed ? c.paperDim : 'transparent' }]}>
                  <Text variant="body" style={{ flex: 1, color: on ? c.brandBlue : c.text, fontFamily: on ? fonts.semibold : fonts.regular }}>{item.label}</Text>
                  {on ? <Icon name="checkmark" size={20} color={c.brandBlue} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
        </View>
      </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  drop: { position: 'absolute', width: 230, borderRadius: 14, borderWidth: 1, paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  dropRow: { minHeight: 42, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { minHeight: 42, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  field: { minHeight: 48, borderRadius: radius.control, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  sheet: {
    width: '100%', maxWidth: 560,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: space.sm,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, minHeight: 48 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { marginHorizontal: space.lg, marginBottom: space.sm, minHeight: 44, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 10 },
  row: { minHeight: 52, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
});
