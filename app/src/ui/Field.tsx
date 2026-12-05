import type React from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';

import { Text } from './Text';

/** Labelled text field. `hint` = one short line under it (keep it to a few words). */
type FieldProps = TextInputProps & { label?: string; hint?: string; error?: string | null; suffix?: string; ref?: React.ComponentProps<typeof TextInput>['ref'] };

export function Field({ label, hint, error, suffix, style, ref, ...rest }: FieldProps) {
  {
    const { c } = useTheme();
    return (
      <View style={{ gap: 6 }}>
        {label ? <Text variant="subheadline" tone="dim">{label}</Text> : null}
        <View style={[styles.box, { backgroundColor: c.paperDim, borderColor: error ? c.danger : 'transparent' }]}>
          <TextInput
            ref={ref}
            placeholderTextColor={c.textDim}
            style={[styles.input, { color: c.text, fontFamily: fonts.regular }, style]}
            {...rest}
          />
          {suffix ? <Text variant="callout" tone="dim">{suffix}</Text> : null}
        </View>
        {error ? <Text variant="footnote" tone="danger">{error}</Text> : hint ? <Text variant="footnote" tone="dim">{hint}</Text> : null}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  box: { minHeight: 48, borderRadius: radius.lg, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // outlineStyle: no browser focus ring inside the rounded box (web only; ignored on native).
  input: { flex: 1, fontSize: 15, paddingVertical: 12, outlineStyle: 'none' } as object,
});
