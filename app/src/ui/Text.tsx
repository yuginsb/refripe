import { Text as RNText, type TextProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { type as typeScale, type TypeVariant } from '@/theme/tokens';

type Tone = 'default' | 'dim' | 'accent' | 'blue' | 'money' | 'danger' | 'onAccent';

export interface AppTextProps extends TextProps {
  variant?: TypeVariant;
  tone?: Tone;
  center?: boolean;
}

/** Every piece of text goes through this (fonts + theme colours). */
export function Text({ variant = 'body', tone = 'default', center, style, ...rest }: AppTextProps) {
  const { c } = useTheme();
  const color = {
    default: c.text, dim: c.textDim, accent: c.accentText, blue: c.brandBlue,
    money: c.money, danger: c.danger, onAccent: c.onAccent,
  }[tone];
  return (
    <RNText
      {...rest}
      style={[typeScale[variant], { color }, center && { textAlign: 'center' }, style]}
    />
  );
}
