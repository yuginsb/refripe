// Public page: centre d'aide (acheter, vendre, paiement et livraison, confiance et sécurité).
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { HELP_MD } from '@/content/pages';
import { LegalPage } from '@/features/legal/LegalPage';
import { Button, Text } from '@/ui';

export default function Route() {
  const router = useRouter();
  return <LegalPage title="Centre d'aide" md={HELP_MD}
    description="Acheter, vendre, payer par Mobile Money, se faire livrer et rester en sécurité sur ReFripe.">
    <View style={{ marginTop: 8, alignItems: 'flex-start', gap: 8 }}>
      <Text variant="headline">Vous ne trouvez pas votre réponse ?</Text>
      <Button title="Poser ma question à l'assistant" icon="chatbubbles-outline" onPress={() => router.push('/assistant')} />
    </View>
  </LegalPage>;
}
