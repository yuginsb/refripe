import { normalizePhone } from '@/features/transactions/logic';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { repo } from '@/api';
import type { CountryCode, Sex } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { LocationFields, placeOk, type Place } from '@/features/profile/LocationFields';
import { peekReturnPath } from '@/auth/guest';
import { PRELAUNCH } from '@/lib/prelaunch';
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
  // Numéro Mobile Money (Côte d'Ivoire, 10 chiffres) : pour recevoir l'argent des ventes et les remboursements.
  const [phone, setPhone] = useState('');
  const phoneDigits = phone.replace(/\D/g, '');
  const phoneOk = /^0\d{9}$/.test(phoneDigits);
  const [lastName, setLastName] = useState('');
  const [place, setPlace] = useState<Place>({ country: 'CI', city: 'Abidjan', district: '' });
  const country: CountryCode = place.country;
  const [adult, setAdult] = useState(false);
  const [username, setUsername] = useState('');
  // Inscription courte : le pseudo est proposé, son champ ne s'ouvre que si on veut le changer (ou s'il est refusé).
  const [editUsername, setEditUsername] = useState(!PRELAUNCH);
  const [selling] = useState(() => PRELAUNCH && peekReturnPath() === '/vendre');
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
        if (!list.length) setEditUsername(true);
      }).catch(() => setEditUsername(true));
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


  // Nom et genre : demandés plus tard, dans « Modifier le profil ».
  const ok = firstName.trim().length > 0 && (PRELAUNCH || (lastName.trim().length > 0 && !!sex)) && check === 'free' && placeOk(place) && adult && phoneOk;

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      await repo.completeSignup({ firstName: firstName.trim(), username: username.trim(), country, city: place.city.trim(), district: place.district.trim(), isAdultConfirmed: adult, sex });
      if (lastName.trim()) await repo.saveDetails({ lastName: lastName.trim(), birthDate: null }).catch(() => {});
      const e164 = normalizePhone(phoneDigits, 'Abidjan');
      if (e164) await repo.setPaymentPhone(e164);
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Réessaie.');
    } finally { setBusy(false); }
  };

  const usernameHint = { idle: 'Visible par tous', checking: 'Vérification…', free: 'Disponible', taken: '', invalid: '' }[check];
  const usernameOpen = editUsername || check === 'taken' || check === 'invalid';
  const usernameError = check === 'taken' ? 'Déjà pris, choisis-en un autre' : check === 'invalid' ? '3 caractères min. : lettres, chiffres, _ ou .' : null;

  return (
    <Screen edges={['bottom']} bottom={<Button testID="signup.submit" title="Créer mon compte" disabled={!ok} loading={busy} onPress={submit} />}>
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        {selling ? <Text variant="body" tone="dim">Dernière étape avant ta première annonce.</Text> : null}
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <Field testID="signup.firstName" label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" maxLength={40} />
          </View>
          {PRELAUNCH ? null : <View style={{ flex: 1 }}>
            <Field testID="signup.lastName" label="Nom" value={lastName} onChangeText={setLastName} autoComplete="family-name" maxLength={40}
              hint="Jamais affiché publiquement" />
          </View>}
        </View>

        <Field testID="signup.phone" label="Téléphone" value={phone} onChangeText={setPhone}
          keyboardType="phone-pad" autoComplete="tel" maxLength={14} placeholder="07 00 00 00 00"
          hint="Pour recevoir l’argent de tes ventes. Jamais affiché publiquement."
          error={phoneDigits.length >= 10 && !phoneOk ? 'Numéro à 10 chiffres commençant par 0' : null} />

        {PRELAUNCH ? null : <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Genre</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip testID="signup.sex.f" label="Femme" selected={sex === 'f'} onPress={() => setSex('f')} />
            <Chip testID="signup.sex.m" label="Homme" selected={sex === 'm'} onPress={() => setSex('m')} />
          </View>
          <Text variant="footnote" tone="dim">Pour écrire « vendeuse » ou « vendeur » sur tes annonces.</Text>
        </View>}

        {!usernameOpen ? (
          username ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text testID="signup.usernameLine" variant="body" tone="dim" style={{ flexShrink: 1 }}>Ton pseudo : <Text variant="headline">{username}</Text></Text>
              <Button testID="signup.usernameEdit" title="Changer" kind="ghost" small onPress={() => setEditUsername(true)} />
            </View>
          ) : null
        ) : <View style={{ gap: 8 }}>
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
        </View>}

        <LocationFields testID="signup" value={place} onChange={setPlace} />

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
