import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { repo } from '@/api';
import { admin, type StaffRole } from '@/api/admin';
import type { Preferences, SizeType } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { SIZES } from '@/lib/catalog';
import { confirm, notify } from '@/lib/confirm';
import { APPEARANCE_LABEL, useTheme, type AppearanceMode } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Chip, Group, Row, Screen, Text, useToast } from '@/ui';

import { HELP_BY_WHATSAPP, HELP_URL } from './constants';

// Generic scales: an « M » is the same for a dress or a t-shirt, a « 40 » for trousers or shorts.
const MY_SIZES: { type: SizeType; label: string }[] = [
  { type: 'haut', label: 'Taille S, M, L' },
  { type: 'pantalon', label: 'Taille 36, 38, 40' },
  { type: 'chaussures', label: 'Pointure' },
];

export function SettingsScreen() {
  const { c, mode, setMode } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { signOut } = useSession();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [sanctions, setSanctions] = useState(0);

  useEffect(() => { repo.loadPreferences().then(setPrefs).catch(() => setPrefs(null)); }, []);
  useEffect(() => {
    admin.myStaffRole().then(setStaffRole).catch(() => setStaffRole(null));
    admin.mySanctions().then((l) => setSanctions(l.length)).catch(() => setSanctions(0));
  }, []);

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
    if (!(await confirm('Supprimer votre compte ?', 'Vos annonces seront retirées et votre profil effacé.', 'Continuer', true))) return;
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
          {staffRole ? (
            <Row icon="key-outline" title="Espace équipe" onPress={() => router.push('/admin')} testID="settings.admin" />
          ) : null}
          {sanctions ? (
            <Row icon="shield-checkmark-outline" title="Avertissements et sanctions" value={String(sanctions)}
              onPress={() => router.push('/sanctions')} testID="settings.sanctions" />
          ) : null}
          <Row icon="ban-outline" title="Membres bloqués" onPress={() => router.push('/bloques')} testID="settings.blocked" />
          <Row icon={HELP_BY_WHATSAPP ? 'logo-whatsapp' : 'mail-outline'} title="Aide" onPress={() => open(HELP_URL)} />
          <Row icon="document-text-outline" title="Conditions d'utilisation" onPress={() => router.push('/cgu')} />
          <Row icon="shield-checkmark-outline" title="Confidentialité" onPress={() => router.push('/confidentialite')} last />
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

