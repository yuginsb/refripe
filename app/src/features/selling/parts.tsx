import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui';

/** Small labelled block used by the sell steps. */
export function Section({ label, children, right, required }: { label: string; children: ReactNode; right?: ReactNode; required?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="headline">{label}{required ? <Text variant="headline" style={{ color: c.accentText }}> *</Text> : null}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

/** "10 %" or "7,5 %". */
export function percent(rate: number): string {
  return `${String(Math.round(rate * 1000) / 10).replace('.', ',')} %`;
}

/** Under a step title: what the « * » means. */
export function RequiredNote() {
  const { c } = useTheme();
  return (
    <Text variant="footnote" tone="dim">
      Les champs marqués d’un <Text variant="footnote" style={{ color: c.accentText }}>*</Text> sont obligatoires.
    </Text>
  );
}
