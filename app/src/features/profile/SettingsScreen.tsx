import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { repo } from '@/api';
import type { Preferences, SizeType } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { SIZES } from '@/lib/catalog';
import { confirm, notify } from '@/lib/confirm';
import { APPEARANCE_LABEL, useTheme, type AppearanceMode } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, Group, Row, Screen, Text, useToast } from '@/ui';

import { HELP_URL, PRIVACY_URL, TERMS_URL } from './constants';

// Generic scales: an « M » is the same for a dress or a t-shirt, a « 40 » for trousers or shorts.
const MY_SIZES: { type: SizeType; label: string }[] = [
  { type: 'haut', label: 'Taille en lettres' },
  { type: 'pantalon', label: 'Taille en chiffres' },
  { type: 'chaussures', label: 'Pointure' },
];

export function SettingsScreen() {
  const { c, mode, setMode } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useSession();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { repo.loadPreferences().then(setPrefs).catch(() => setPrefs(null)); }, []);

  const setSize = async (type: SizeType, value: string) => {
    if (!prefs) return;
    const sizes = { ...prefs.sizes };
    if (sizes[type] === value) delete sizes[type]; else sizes[type] = value;
    const next = { ...prefs, sizes };
    setPrefs(next);
    try { await repo.savePreferences(next); } catch { toast('Enregistrement impossible'); }
  };

  const open = (url: string) => { Linking.openURL(url).catch(() => toast('Lien indisponible')); };

  const deleteAccount = async () => {
    if (!(await confirm('Supprimer ton compte ?', 'Tes annonces seront retirées et ton profil effacé.', 'Continuer', true))) return;
    if (!(await confirm('Dernière confirmation', 'La suppression est définitive.', 'Supprimer', true))) return;
    setDeleting(true);
    try {
      await repo.deleteAccount();
      await signOut();
    } catch (e) {
      setDeleting(false);
      notify('Suppression impossible', e instanceof Error ? e.message : undefined);
    }
  };

  const version = Constants.expoConfig?.version ?? '';

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Réglages' }} />
      <View style={{ gap: space.xl, paddingTop: space.md }}>
        <View style={{ gap: 8 }}>
          <Text variant="headline">Apparence</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['system', 'light', 'dark'] as AppearanceMode[]).map((m) => (
              <Chip key={m} testID={`settings.appearance.${m}`} label={APPEARANCE_LABEL[m]} selected={mode === m} onPress={() => setMode(m)} />
            ))}
          </View>
        </View>

        <View style={{ gap: 12 }}>
          <Text variant="headline">Mes tailles</Text>
          <Text variant="footnote" tone="dim">Pour te proposer des articles à ta taille. Une même taille vaut pour tous les vêtements qui l’utilisent.</Text>
          {MY_SIZES.map((s) => (
            <View key={s.type} style={{ gap: 6 }}>
              <Text variant="subheadline" tone="dim">{s.label}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {SIZES[s.type].map((v) => (
                  <Chip key={v} label={v} selected={prefs?.sizes[s.type] === v} disabled={!prefs}
                    onPress={() => setSize(s.type, v)} testID={`settings.size.${s.type}.${v}`} />
                ))}
              </ScrollView>
            </View>
          ))}
        </View>

        <Group>
          <Row icon="ban-outline" title="Membres bloqués" onPress={() => router.push('/bloques')} testID="settings.blocked" />
          <Row icon="logo-whatsapp" title="Aide" onPress={() => open(HELP_URL)} />
          <Row icon="document-text-outline" title="Conditions d'utilisation" onPress={() => open(TERMS_URL)} />
          <Row icon="shield-checkmark-outline" title="Confidentialité" onPress={() => open(PRIVACY_URL)} last />
        </Group>

        <Group>
          <Row icon="log-out-outline" title="Se déconnecter" onPress={signOut} testID="settings.signOut" />
          <Row icon="trash-outline" title={deleting ? 'Suppression…' : 'Supprimer mon compte'} danger
            onPress={deleting ? undefined : deleteAccount} testID="settings.deleteAccount" last />
        </Group>

        <Text variant="footnote" tone="dim" center style={{ color: c.textDim }}>ReFripe {version}</Text>
      </View>
    </Screen>
  );
}
