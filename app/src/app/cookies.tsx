// Public page: politique de cookies, with the settings (essential only, nothing to switch on today).
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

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
  // « Paramètres des cookies » in the footer lands on #parametres.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || window.location.hash !== '#parametres') return undefined;
    const t = setTimeout(() => document.getElementById('parametres')?.scrollIntoView({ behavior: 'smooth' }), 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <LegalPage title="Politique de cookies" updated={LEGAL_UPDATED} md={COOKIES_MD}
      description="ReFripe n'utilise ni cookies publicitaires ni pistage : seulement ce qu'il faut pour te connecter et vendre.">
      <View nativeID="parametres" testID="cookies.settings" style={{ gap: space.sm, marginTop: space.md }}>
        <Text variant="title3">Paramètres des cookies</Text>
        <Setting title="Indispensables" text="Connexion, mode clair ou sombre, brouillon de vente." state="Toujours actifs" />
        <Setting title="Mesure d'audience" text="ReFripe n'en utilise pas aujourd'hui." state="Non utilisée" />
        <Setting title="Publicité et réseaux sociaux" text="Aucun cookie publicitaire, aucun bouton qui te piste." state="Non utilisés" />
      </View>
    </LegalPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  state: { borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 5 },
});
