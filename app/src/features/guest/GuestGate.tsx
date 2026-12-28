// Shown on Favoris / Vendre / Messages / Profil when nobody is signed in (web guest browsing).
import { useRouter } from 'expo-router';
import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/auth/AuthProvider';
import { useAskSignIn } from '@/auth/guest';
import { SellerPage } from '@/features/sellers/SellerPage';
import { PRELAUNCH } from '@/lib/prelaunch';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, type IconName, Screen, Text } from '@/ui';

export type GateKind = 'favoris' | 'vendre' | 'messages' | 'profil';

const COPY: Record<GateKind, { icon: IconName; title: string; text: string; cta: string; mode: 'login' | 'signup' }> = {
  favoris: { icon: 'heart-outline', title: 'Gardez les pièces qui vous plaisent', text: 'Avec un compte, vos favoris vous suivent sur votre téléphone et votre ordinateur, et une alerte vous arrive quand leur prix baisse.', cta: 'Créer un compte', mode: 'signup' },
  vendre: { icon: 'pricetag-outline', title: 'Vendez ce que vous ne portez plus', text: 'Quelques photos, un prix, et votre annonce est en ligne. Le paiement arrive sur votre numéro Mobile Money dès que la réception est confirmée.', cta: 'Commencer à vendre', mode: 'signup' },
  messages: { icon: 'chatbubble-outline', title: 'Discutez avec les vendeurs et vendeuses', text: 'Posez vos questions, négociez, fixez un rendez-vous de remise : tout se passe ici, sans donner votre numéro.', cta: 'Créer un compte', mode: 'signup' },
  profil: { icon: 'person-outline', title: 'Votre compte ReFripe', text: 'Vos achats, vos ventes, votre dressing et vos réglages.', cta: 'Créer un compte', mode: 'signup' },
};

export function GuestGate({ kind }: { kind: GateKind }) {
  const { c } = useTheme();
  const router = useRouter();
  const ask = useAskSignIn();
  const k = COPY[kind];
  return (
    <Screen>
      <View style={styles.wrap} testID={`guest.${kind}`}>
        <View style={styles.icon}>
          <Icon name={k.icon} size={30} color={c.accentText} />
        </View>
        <Text variant="title" center>{k.title}</Text>
        <Text variant="body" tone="dim" center style={{ maxWidth: 420 }}>{k.text}</Text>
        <View style={styles.actions}>
          <Button testID="guest.signup" title={k.cta} onPress={() => ask(k.mode, kind === 'vendre' ? '/vendre' : undefined)} />
          <Button testID="guest.login" title="J'ai déjà un compte" kind="secondary" onPress={() => ask('login', kind === 'vendre' ? '/vendre' : undefined)} />
          <Button title="Voir les articles" kind="ghost" small onPress={() => router.navigate('/')} />
        </View>
      </View>
    </Screen>
  );
}

/** Renders `Screen` when signed in, the guest panel otherwise. */
export function withAccount(kind: GateKind, Screen: ComponentType) {
  return function Gated() {
    const { status } = useSession();
    if (status === 'ready') return <Screen />;
    return PRELAUNCH && kind === 'vendre' ? <SellerPage /> : <GuestGate kind={kind} />;
  };
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingTop: 64, paddingHorizontal: space.lg },
  icon: { alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
  actions: { maxWidth: 360, width: "100%", marginTop: space.md, gap: 10, alignSelf: "center" },
});
