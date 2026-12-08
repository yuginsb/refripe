import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { repo } from '@/api';
import type { CountryCode, Sex } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { citiesOf, COUNTRIES, DISTRICTS, type City } from '@/lib/catalog';
import { USERNAME_RE } from '@/lib/usernames';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Icon, Screen, Select, Text } from '@/ui';

type Check = 'idle' | 'checking' | 'free' | 'taken' | 'invalid';

/** New account: name, handle (suggested from the name), country → city → commune lists, 18+. */
export default function CompleteProfile() {
  const { c } = useTheme();
  const { refreshProfile, signOut } = useSession();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [country, setCountry] = useState<CountryCode>('CI');
  const [city, setCity] = useState<City>('Abidjan');
  const [district, setDistrict] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [touchedUsername, setTouchedUsername] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [check, setCheck] = useState<Check>('idle');
  const [adult, setAdult] = useState(false);
  const [sex, setSex] = useState<Sex | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  // Suggestions from first + last name (debounced); the first one pre-fills the handle until the person types their own.
  useEffect(() => {
    if (firstName.trim().length < 2) { setSuggestions([]); return undefined; }
    const t = setTimeout(() => {
      repo.suggestUsernames(firstName, lastName, country).then((list) => {
        setSuggestions(list);
        if (!touchedUsername && list[0]) setUsername(list[0]);
      }).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [firstName, lastName, country, touchedUsername]);

  // Live availability of the handle.
  useEffect(() => {
    const u = username.trim();
    if (!u) { setCheck('idle'); return undefined; }
    if (!USERNAME_RE.test(u)) { setCheck('invalid'); return undefined; }
    setCheck('checking');
    const id = ++seq.current;
    const t = setTimeout(() => {
      repo.usernameAvailable(u).then((free) => { if (id === seq.current) setCheck(free ? 'free' : 'taken'); }).catch(() => setCheck('idle'));
    }, 300);
    return () => clearTimeout(t);
  }, [username]);

  const onCountry = (v: CountryCode) => {
    setCountry(v);
    const first = citiesOf(v)[0];
    if (first) setCity(first);
    setDistrict(null);
  };

  const ok = firstName.trim().length > 0 && !!sex && check === 'free' && !!district && adult;

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await repo.completeSignup({ firstName: firstName.trim(), username: username.trim(), country, city, district: district ?? '', isAdultConfirmed: adult, sex });
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Réessaie.');
    } finally { setBusy(false); }
  };

  const usernameHint = { idle: 'Visible par tous', checking: 'Vérification…', free: 'Disponible', taken: '', invalid: '' }[check];
  const usernameError = check === 'taken' ? 'Déjà pris, choisis-en un autre' : check === 'invalid' ? '3 caractères min. : lettres, chiffres, _ ou .' : null;

  return (
    <Screen edges={['bottom']} bottom={<Button testID="signup.submit" title="Créer mon compte" disabled={!ok} loading={busy} onPress={submit} />}>
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field testID="signup.firstName" label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" maxLength={40} />
          </View>
          <View style={{ flex: 1 }}>
            <Field testID="signup.lastName" label="Nom" value={lastName} onChangeText={setLastName} autoComplete="family-name" maxLength={40}
              hint="Jamais affiché" />
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Je suis</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip testID="signup.sex.f" label="Une femme" selected={sex === 'f'} onPress={() => setSex('f')} />
            <Chip testID="signup.sex.m" label="Un homme" selected={sex === 'm'} onPress={() => setSex('m')} />
          </View>
          <Text variant="footnote" tone="dim">Pour écrire « vendeuse » ou « vendeur » sur tes annonces.</Text>
        </View>

        <View style={{ gap: 8 }}>
          <Field testID="signup.username" label="Pseudo" value={username} autoCapitalize="none" autoCorrect={false} maxLength={30}
            onChangeText={(t) => { setTouchedUsername(true); setUsername(t.replace(/\s/g, '')); }}
            hint={usernameHint} error={usernameError} />
          {suggestions.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {suggestions.map((s) => (
                <Chip key={s} label={s} selected={s === username} testID={`signup.suggestion.${s}`}
                  onPress={() => { setTouchedUsername(true); setUsername(s); }} />
              ))}
            </View>
          ) : null}
        </View>

        <Select testID="signup.country" label="Pays" value={country} onChange={onCountry}
          options={COUNTRIES.map((x) => ({ value: x.code, label: x.label }))} />
        <Select testID="signup.city" label="Ville" value={city} onChange={(v) => { setCity(v); setDistrict(null); }}
          options={citiesOf(country).map((x) => ({ value: x, label: x }))} />
        <Select testID="signup.district" label="Commune" value={district} onChange={setDistrict} placeholder="Choisis ta commune"
          options={DISTRICTS[city].map((d) => ({ value: d, label: d }))} />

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
