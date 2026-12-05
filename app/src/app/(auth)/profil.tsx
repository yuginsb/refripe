import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { repo } from '@/api';
import { useSession } from '@/auth/AuthProvider';
import { CITIES, DISTRICTS } from '@/lib/catalog';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Icon, Screen, Text } from '@/ui';

/** New account: first name, handle, city, commune, 18+ confirmation. */
export default function CompleteProfile() {
  const { c } = useTheme();
  const { refreshProfile, signOut } = useSession();
  const [firstName, setFirstName] = useState('');
  const [username, setUsername] = useState('');
  const [city, setCity] = useState<(typeof CITIES)[number]>('Abidjan');
  const [district, setDistrict] = useState('');
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameOk = /^[A-Za-z0-9_.]{3,30}$/.test(username);
  const ok = firstName.trim().length > 0 && usernameOk && !!district && adult;

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await repo.completeSignup({ firstName: firstName.trim(), username, city, district, isAdultConfirmed: adult });
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Réessaie.');
    } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={<Button testID="signup.submit" title="Créer mon compte" disabled={!ok} loading={busy} onPress={submit} />}>
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        <Field testID="signup.firstName" label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" />
        <Field testID="signup.username" label="Pseudo" value={username} onChangeText={setUsername} autoCapitalize="none"
          hint="Visible par tous" error={username && !usernameOk ? '3 caractères min. : lettres, chiffres, _ ou .' : null} />
        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Ville</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {CITIES.map((v) => <Chip key={v} label={v} selected={city === v} onPress={() => { setCity(v); setDistrict(''); }} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Commune</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {DISTRICTS[city].map((d) => <Chip key={d} label={d} selected={district === d} onPress={() => setDistrict(d)} testID={`signup.district.${d}`} />)}
          </View>
        </View>
        <Pressable testID="signup.adult" accessibilityRole="checkbox" accessibilityState={{ checked: adult }} onPress={() => setAdult(!adult)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
          <Icon name={adult ? 'checkbox' : 'square-outline'} color={adult ? c.brandBlue : c.textDim} />
          <Text variant="body">J'ai 18 ans ou plus</Text>
        </Pressable>
        {error ? <Text variant="footnote" tone="danger">{error}</Text> : null}
        <Button title="Me déconnecter" kind="ghost" small onPress={signOut} />
      </View>
    </Screen>
  );
}
