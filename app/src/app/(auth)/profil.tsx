import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { repo } from '@/api';
import type { CountryCode, Sex } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { LocationFields, placeOk, type Place } from '@/features/profile/LocationFields';
import { ageOf, maskBirth, parseBirth } from '@/lib/birthdate';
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
  const [place, setPlace] = useState<Place>({ country: 'CI', city: 'Abidjan', district: '' });
  const country: CountryCode = place.country;
  const [birth, setBirth] = useState('');
  const [username, setUsername] = useState('');
  const [touchedUsername, setTouchedUsername] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [check, setCheck] = useState<Check>('idle');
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

  const birthIso = parseBirth(birth);
  const adult = !!birthIso && ageOf(birthIso) >= 18;
  const birthError = birth.length === 10 && !birthIso ? 'Date invalide' : birthIso && !adult ? 'ReFripe est réservé aux 18 ans et plus' : null;

  const ok = firstName.trim().length > 0 && lastName.trim().length > 0 && !!sex && check === 'free' && placeOk(place) && adult;

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await repo.completeSignup({ firstName: firstName.trim(), username: username.trim(), country, city: place.city.trim(), district: place.district.trim(), isAdultConfirmed: adult, sex });
      await repo.saveDetails({ lastName: lastName.trim(), birthDate: birthIso }).catch(() => {});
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
              hint="Jamais affiché publiquement" />
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Genre</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip testID="signup.sex.f" label="Femme" selected={sex === 'f'} onPress={() => setSex('f')} />
            <Chip testID="signup.sex.m" label="Homme" selected={sex === 'm'} onPress={() => setSex('m')} />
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

        <Field testID="signup.birth" label="Date de naissance" placeholder="JJ/MM/AAAA" value={birth}
          onChangeText={(t) => setBirth(maskBirth(t))} keyboardType="number-pad" inputMode="numeric" maxLength={10}
          hint="Jamais affichée. Il faut avoir 18 ans." error={birthError} />

        <LocationFields testID="signup" value={place} onChange={setPlace} />
        {error ? <Text variant="footnote" tone="danger">{error}</Text> : null}
        <Button title="Me déconnecter" kind="ghost" small onPress={signOut} />
      </View>
    </Screen>
  );
}
