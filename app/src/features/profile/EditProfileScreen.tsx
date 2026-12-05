import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { CITIES, DISTRICTS } from '@/lib/catalog';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Screen, Text, useToast } from '@/ui';

import { USERNAME_RE } from './constants';

type City = (typeof CITIES)[number];
const asCity = (v: string | undefined): City => (CITIES.includes(v as City) ? (v as City) : 'Abidjan');

export function EditProfileScreen() {
  const router = useRouter();
  const toast = useToast();
  const { profile, refreshProfile } = useSession();
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [city, setCity] = useState<City>(asCity(profile?.city));
  const [district, setDistrict] = useState(profile?.district ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameOk = USERNAME_RE.test(username);
  const districtOk = DISTRICTS[city].includes(district);
  const changed = !!profile && (firstName.trim() !== profile.firstName || username !== profile.username || city !== profile.city || district !== profile.district);
  const ok = firstName.trim().length > 0 && usernameOk && districtOk && changed;

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await repo.updateProfile({ firstName: firstName.trim(), username, city, district });
      await refreshProfile();
      toast('Profil enregistré');
      if (router.canGoBack()) router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Réessaie.';
      setError(/duplicate|unique|username/i.test(msg) ? 'Ce pseudo est déjà pris.' : msg);
    } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={<Button testID="editProfile.save" title="Enregistrer" disabled={!ok} loading={busy} onPress={save} />}>
      <Stack.Screen options={{ title: 'Modifier le profil' }} />
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        <Field testID="editProfile.firstName" label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" maxLength={40} />
        <Field testID="editProfile.username" label="Pseudo" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
          hint="Visible par tous" error={username && !usernameOk ? '3 caractères min. : lettres, chiffres, _ ou .' : null} />
        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Ville</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {CITIES.map((v) => <Chip key={v} label={v} selected={city === v} onPress={() => { if (v !== city) { setCity(v); setDistrict(''); } }} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Commune</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DISTRICTS[city].map((d) => <Chip key={d} label={d} selected={district === d} onPress={() => setDistrict(d)} testID={`editProfile.district.${d}`} />)}
          </View>
        </View>
        {error ? <Text variant="footnote" tone="danger">{error}</Text> : null}
      </View>
    </Screen>
  );
}
