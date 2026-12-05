import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/ui';

/** Small labelled block used by the sell steps. */
export function Section({ label, children, right }: { label: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="headline">{label}</Text>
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
