// Phone number: a country part (flag + code, Côte d'Ivoire only for the launch) and a short
// field for the local number « 07 07 07 07 07 », same look as the amount fields.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

export interface PhoneCountry { code: string; name: string; dial: string; flag: string[]; digits: number; placeholder: string }

/** Countries open for payment. Côte d'Ivoire only for now; add others here later. */
export const PHONE_COUNTRIES: PhoneCountry[] = [
  { code: 'CI', name: "Côte d'Ivoire", dial: '+225', flag: ['#F77F00', '#FFFFFF', '#009E60'], digits: 10, placeholder: '07 07 07 07 07' },
];

/** Vertical tricolour drawn with views (emoji flags do not show on Windows). */
function Flag({ colors }: { colors: string[] }) {
  const { c } = useTheme();
  return (
    <View style={[styles.flag, { borderColor: c.line }]}>
      {colors.map((col, i) => <View key={i} style={{ flex: 1, backgroundColor: col }} />)}
    </View>
  );
}

/** « 0707070707 » → « 07 07 07 07 07 ». */
const group = (d: string) => d.replace(/(\d{2})(?=\d)/g, '$1 ');

export function PhoneField({ label, value, onChange, error, hint, testID, country = 'CI', onCountry }: {
  label?: string; value: string; onChange: (digits: string) => void; error?: string | null; hint?: string; testID?: string;
  country?: string; onCountry?: (code: string) => void;
}) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const cur = PHONE_COUNTRIES.find((x) => x.code === country) ?? PHONE_COUNTRIES[0];
  const lineColor = error ? c.danger : c.lineStrong;
  // Focus : trait vert de la marque sous le numéro, comme les autres champs.
  const numColor = error ? c.danger : focused ? c.accent : c.lineStrong;
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text variant="subheadline" tone="dim">{label}</Text> : null}
      <View style={styles.row}>
        <Pressable testID={testID ? `${testID}.country` : undefined} accessibilityRole="button" accessibilityLabel={`Pays : ${cur.name} ${cur.dial}`}
          onPress={() => setOpen((o) => !o)} style={[styles.country, { borderBottomColor: lineColor }]}>
          <Flag colors={cur.flag} />
          <Text variant="body">{cur.dial}</Text>
          <Icon name="chevron-down" size={14} color={c.textDim} />
        </Pressable>
        <View style={[styles.numBox, { borderBottomColor: numColor }]}>
          <TextInput
            testID={testID}
            value={group(value)}
            onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, cur.digits))}
            placeholder={cur.placeholder}
            placeholderTextColor={c.textDim}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="phone-pad"
            autoComplete="tel-national"
            accessibilityLabel={label ?? 'Numéro de téléphone'}
            style={[styles.input, { color: c.text, fontFamily: fonts.regular }]}
          />
        </View>
      </View>
      {open ? (
        <View style={[styles.menu, { backgroundColor: c.card, borderColor: c.line }]}>
          {PHONE_COUNTRIES.map((x) => (
            <Pressable key={x.code} accessibilityRole="button" onPress={() => { onCountry?.(x.code); setOpen(false); }} style={styles.menuRow}>
              <Flag colors={x.flag} />
              <Text variant="callout" style={{ flex: 1 }}>{x.name}</Text>
              <Text variant="callout" tone="dim">{x.dial}</Text>
              {x.code === cur.code ? <Icon name="checkmark" size={16} color={c.accentText} /> : null}
            </Pressable>
          ))}
          <Text variant="footnote" tone="dim" style={{ paddingHorizontal: 12, paddingBottom: 10 }}>D&apos;autres pays arrivent bientôt.</Text>
        </View>
      ) : null}
      {error ? <Text variant="footnote" tone="danger">{error}</Text> : hint ? <Text variant="footnote" tone="dim">{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  country: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderBottomWidth: 1.5, paddingRight: 2 },
  flag: { width: 22, height: 15, borderRadius: 2, overflow: 'hidden', flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth },
  numBox: { width: 170, minHeight: 44, borderBottomWidth: 1.5, justifyContent: 'center' },
  input: { fontSize: 15, paddingVertical: 12, minWidth: 0, outlineStyle: 'none' } as object,
  menu: { alignSelf: 'flex-start', minWidth: 260, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingTop: 4 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
});
