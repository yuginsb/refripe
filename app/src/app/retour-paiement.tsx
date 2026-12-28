// Retour depuis la page de paiement (SasPay, Jèko) quand l'achat a été fait dans l'appli.
// Le prestataire n'accepte qu'une adresse https : il renvoie ici, et la page rouvre l'appli
// (refripe://commande/<ref>), ce qui ferme la fenêtre de paiement. Sans « app=1 » (site), on file
// directement sur la commande.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Platform, View } from 'react-native';

import { space } from '@/theme/tokens';
import { Button, Icon, Screen, Text } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function PaymentReturn() {
  const { c } = useTheme();
  const { ref, payment, app } = useLocalSearchParams<{ ref?: string; payment?: string; app?: string }>();
  const safeRef = /^[0-9a-z]{10}$/i.test(String(ref ?? '')) ? String(ref).toLowerCase() : '';
  const status = payment === 'error' ? 'error' : 'success';
  const appLink = safeRef ? `refripe://commande/${safeRef}?payment=${status}` : 'refripe://';

  useEffect(() => {
    if (Platform.OS !== 'web') {
      // Ouverte dans l'appli par un lien : aller à la commande.
      if (safeRef) router.replace({ pathname: '/commande/[id]', params: { id: safeRef, payment: status } });
      return;
    }
    if (app === '1') window.location.replace(appLink);
    else if (safeRef) router.replace({ pathname: '/commande/[id]', params: { id: safeRef, payment: status } });
  }, [app, appLink, safeRef, status]);

  const ok = status === 'success';
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Paiement' }} />
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
        <Icon name={ok ? 'checkmark-circle-outline' : 'close-circle-outline'} size={56} color={ok ? c.money : c.textDim} />
        <Text variant="title" center>{ok ? 'Paiement terminé' : 'Paiement non abouti'}</Text>
        <Text variant="callout" tone="dim" center>
          {ok ? 'Retournez dans l’appli ReFripe : votre commande s’y met à jour.' : 'Retournez dans l’appli ReFripe pour réessayer.'}
        </Text>
        <Button title="Ouvrir l’appli ReFripe" onPress={() => void Linking.openURL(appLink)} testID="return.open" />
      </View>
    </Screen>
  );
}
