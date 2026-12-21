import type React from 'react';
import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';

import { Text } from './Text';

/** Labelled text field. `hint` = one short line under it (keep it to a few words). */
/** `variant="line"`: no box, only a line under the text (amounts); `width` caps the field. */
type FieldProps = TextInputProps & {
  label?: string; hint?: string; error?: string | null; suffix?: string; ref?: React.ComponentProps<typeof TextInput>['ref'];
  variant?: 'box' | 'line'; width?: number;
  /** Shows « * » after the label (required field). */
  required?: boolean;
};

export function Field({ label, hint, error, suffix, style, ref, variant = 'box', width, required, onFocus, onBlur, ...rest }: FieldProps) {
  {
    const { c } = useTheme();
    // Focus : contour (ou trait) vert de la marque, comme le champ des messages.
    const [focused, setFocused] = useState(false);
    const edge = error ? c.danger : focused ? c.accent : null;
    return (
      <View style={{ gap: 6, maxWidth: width, width: width ? '100%' : undefined }}>
        {label ? (
          <Text variant="subheadline" tone="dim">
            {label}{required ? <Text variant="subheadline" style={{ color: c.accentText }}> *</Text> : null}
          </Text>
        ) : null}
        <View style={variant === 'line'
          ? [styles.line, { borderBottomColor: edge ?? c.lineStrong }]
          : [styles.box, { backgroundColor: c.paperDim, borderColor: edge ?? 'transparent' }]}>
          <TextInput
            ref={ref}
            placeholderTextColor={c.textDim}
            style={[styles.input, { color: c.text, fontFamily: fonts.regular }, style]}
            onFocus={(e) => { setFocused(true); onFocus?.(e); }}
            onBlur={(e) => { setFocused(false); onBlur?.(e); }}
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
  box: { minHeight: 48, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // outlineStyle: no browser focus ring inside the rounded box (web only; ignored on native).
  line: { minHeight: 44, borderBottomWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 8 },
  // minWidth 0: lets the input shrink so the suffix never overflows (web).
  input: { flex: 1, minWidth: 0, fontSize: 15, paddingVertical: 12, outlineStyle: 'none' } as object,
});
