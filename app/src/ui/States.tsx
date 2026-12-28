import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function Loading() {
  const { c } = useTheme();
  return <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={c.textDim} /></View>;
}

/** Empty or error state: icon, one short title, optional one-line message and action. */
export function EmptyState({ icon = 'search-outline', title, message, action, onAction }: {
  icon?: IconName; title: string; message?: string; action?: string; onAction?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: 48, paddingHorizontal: 24, alignItems: 'center', gap: 10 }}>
      <Icon name={icon} size={36} color={c.textDim} />
      <Text variant="headline" center>{title}</Text>
      {message ? <Text variant="callout" tone="dim" center>{message}</Text> : null}
      {action && onAction ? <Button title={action} kind="secondary" small onPress={onAction} style={{ marginTop: 6 }} /> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Réessayez dans un instant.';
  return <EmptyState icon="cloud-offline-outline" title="Oups, ça n'a pas marché" message={message} action={onRetry ? 'Réessayer' : undefined} onAction={onRetry} />;
}
