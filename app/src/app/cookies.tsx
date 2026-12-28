// Public page: politique de cookies, with the settings (essential only, nothing to switch on today).
import { StyleSheet, View } from 'react-native';

import { COOKIES_MD, LEGAL_UPDATED } from '@/content/legal';
import { LegalPage } from '@/features/legal/LegalPage';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

function Setting({ title, text, state }: { title: string; text: string; state: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: c.line }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body">{title}</Text>
        <Text variant="footnote" tone="dim">{text}</Text>
      </View>
      <View style={[styles.state, { backgroundColor: c.paperDim }]}><Text variant="caption" tone="dim">{state}</Text></View>
    </View>
  );
}

export default function Route() {
  return (
    <LegalPage title="Politique de cookies" updated={LEGAL_UPDATED} md={COOKIES_MD}
      description="ReFripe n'utilise ni cookies publicitaires ni pistage : seulement ce qu'il faut pour vous connecter et vendre.">
      <View nativeID="parametres" testID="cookies.settings" style={{ gap: space.sm, marginTop: space.md }}>
        <Text variant="title3">Paramètres des cookies</Text>
        <Setting title="Indispensables" text="Connexion, mode clair ou sombre, brouillon de vente." state="Toujours actifs" />
        <Setting title="Statistiques de visite" text="Anonymes et sans cookies (Cloudflare Web Analytics) : rien n'est enregistré dans votre navigateur." state="Sans cookies" />
        <Setting title="Publicité et réseaux sociaux" text="Aucun cookie publicitaire, aucun bouton qui vous piste." state="Non utilisés" />
      </View>
    </LegalPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  state: { borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 5 },
});
