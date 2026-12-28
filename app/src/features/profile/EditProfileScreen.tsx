import * as ImagePicker from 'expo-image-picker';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { repo } from '@/api';
import type { LocalPhoto, Sex } from '@/api/types';
import { useSession } from '@/auth/AuthProvider';
import { countryOfCity } from '@/lib/geo';
import { confirm } from '@/lib/confirm';
import { USERNAME_RE } from '@/lib/usernames';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, Chip, Field, Icon, Screen, Select, Text, useToast } from '@/ui';

import { compress } from '../selling/photos';

import { AvatarCropper } from './AvatarCropper';
import { LocationFields, placeOk, type Place } from './LocationFields';

/** Réglages › Modifier le profil: photo, first name, handle, country → city → commune. */
export function EditProfileScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { profile, refreshProfile } = useSession();
  const [firstName, setFirstName] = useState(profile?.firstName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const initialPlace: Place = { country: profile?.country || countryOfCity(profile?.city) || 'CI', city: profile?.city ?? '', district: profile?.district ?? '' };
  const [place, setPlace] = useState<Place>(initialPlace);
  // Private details (last name, birth date): loaded apart, saved apart.
  const [lastName, setLastName] = useState('');
  const [address, setAddress] = useState('');
  const [details0, setDetails0] = useState<{ lastName: string; birthDate: string | null; deliveryAddress?: string } | null>(null);
  useEffect(() => {
    repo.details().then((d) => { setLastName(d.lastName); setAddress(d.deliveryAddress ?? ''); setDetails0(d); })
      .catch(() => setDetails0({ lastName: '', birthDate: null }));
  }, []);
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const usernameOk = USERNAME_RE.test(username);
  useEffect(() => {
    setTaken(false);
    if (!usernameOk || username === profile?.username) return undefined;
    const id = ++seq.current;
    const t = setTimeout(() => { repo.usernameAvailable(username).then((free) => { if (id === seq.current) setTaken(!free); }).catch(() => {}); }, 300);
    return () => clearTimeout(t);
  }, [username, usernameOk, profile?.username]);

  const detailsChanged = !!details0 && lastName.trim() !== details0.lastName;
  const addressChanged = !!details0 && address.trim() !== (details0.deliveryAddress ?? '');
  const changed = !!profile && (firstName.trim() !== profile.firstName || username !== profile.username
    || place.city !== profile.city || place.district !== profile.district || place.country !== profile.country || sex !== profile.sex);
  const ok = firstName.trim().length > 0 && usernameOk && !taken && placeOk(place) && (changed || detailsChanged || addressChanged);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      if (changed) await repo.updateProfile({ firstName: firstName.trim(), username, country: place.country, city: place.city.trim(), district: place.district.trim(), sex });
      if (addressChanged) await repo.saveDeliveryAddress(address.trim());
      if (detailsChanged) await repo.saveDetails({ lastName: lastName.trim(), birthDate: details0?.birthDate ?? null });
      await refreshProfile();
      toast('Profil enregistré');
      if (router.canGoBack()) router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Réessayez.';
      setError(/duplicate|unique|username/i.test(msg) ? 'Ce pseudo est déjà pris.' : msg);
    } finally { setBusy(false); }
  };

  // Pick → frame in the cropper → saved only on « Valider ».
  const [framing, setFraming] = useState<LocalPhoto | null>(null);
  const pickPhoto = async () => {
    setError(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets[0]) return;
    setFraming(await compress(res.assets[0]));
  };
  const savePhoto = async (uri: string) => {
    setPhotoBusy(true);
    try {
      await repo.setAvatar(uri);
      await refreshProfile();
      setFraming(null);
      toast('Photo enregistrée');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi de la photo impossible.');
      setFraming(null);
    } finally { setPhotoBusy(false); }
  };

  const removePhoto = async () => {
    if (!(await confirm('Retirer la photo ?', 'Votre initiale s\'affichera à la place.', 'Retirer', true))) return;
    setPhotoBusy(true);
    try { await repo.removeAvatar(); await refreshProfile(); } catch (e) { setError(e instanceof Error ? e.message : 'Réessayez.'); } finally { setPhotoBusy(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={<Button testID="editProfile.save" title="Enregistrer" disabled={!ok} loading={busy} onPress={save} />}>
      <Stack.Screen options={{ title: 'Modifier le profil' }} />
      <AvatarCropper photo={framing} busy={photoBusy} onCancel={() => setFraming(null)} onConfirm={(uri) => void savePhoto(uri)} />
      <View style={{ gap: space.lg, paddingTop: space.lg }}>
        <View style={styles.photoRow}>
          <Pressable testID="editProfile.photo" accessibilityRole="button" accessibilityLabel="Changer la photo de profil" onPress={pickPhoto}>
            <Avatar profile={profile} size={84} />
            <View style={[styles.badge, { backgroundColor: c.accent, borderColor: c.paper }]}>
              {photoBusy ? <ActivityIndicator size="small" color={c.onAccent} /> : <Icon name="camera" size={16} color={c.onAccent} />}
            </View>
          </Pressable>
          <View style={{ gap: 4 }}>
            <Button title={profile?.avatarUrl ? 'Changer la photo' : 'Ajouter une photo'} kind="secondary" small onPress={pickPhoto} />
            {profile?.avatarUrl ? <Button title="Retirer" kind="ghost" small onPress={removePhoto} /> : null}
          </View>
        </View>

        <Field testID="editProfile.firstName" label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" maxLength={40} />
        <Field testID="editProfile.lastName" label="Nom" value={lastName} onChangeText={setLastName} autoComplete="family-name" maxLength={60}
          hint="Jamais affiché publiquement" />
        <Field testID="editProfile.username" label="Pseudo" value={username} onChangeText={(t) => setUsername(t.replace(/\s/g, ''))}
          autoCapitalize="none" autoCorrect={false} maxLength={30} hint="Visible par tous"
          error={username && !usernameOk ? '3 caractères min. : lettres, chiffres, _ ou .' : taken ? 'Déjà pris, choisissez-en un autre' : null} />
        <View style={{ gap: 8 }}>
          <Text variant="subheadline" tone="dim">Genre</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip testID="editProfile.sex.f" label="Femme" selected={sex === 'f'} onPress={() => setSex('f')} />
            <Chip testID="editProfile.sex.m" label="Homme" selected={sex === 'm'} onPress={() => setSex('m')} />
          </View>
        </View>
        <LocationFields testID="editProfile" value={place} onChange={setPlace} />
        <Field testID="editProfile.address" label="Adresse de livraison" value={address} onChangeText={setAddress} multiline maxLength={300}
          placeholder="Commune, quartier, rue, repère" hint="Pour la livraison à domicile. Visible seulement par la personne qui vous vend un article." />
        {error ? <Text variant="footnote" tone="danger">{error}</Text> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  badge: { position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
