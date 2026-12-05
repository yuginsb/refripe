import { useRouter } from 'expo-router';

import { EmptyState, Screen } from '@/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <EmptyState icon="help-circle-outline" title="Page introuvable" action="Retour à l'accueil" onAction={() => router.replace('/')} />
    </Screen>
  );
}
