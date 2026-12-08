// Pays → Ville → Commune, for every African country. A city missing from the list can be typed
// (« Autre ville »); a city without a commune list takes a free « Quartier » field.
import { useState } from 'react';
import { View } from 'react-native';

import { AFRICA, citiesOf, districtsOf, OTHER_CITY } from '@/lib/geo';
import { space } from '@/theme/tokens';
import { Field, Select } from '@/ui';

export interface Place { country: string; city: string; district: string }

/** A place is complete when it has a city and, for cities with a commune list, a commune. */
export const placeOk = (p: Place) => !!p.country && !!p.city.trim() && (districtsOf(p.city).length === 0 || districtsOf(p.city).includes(p.district));

export function LocationFields({ value, onChange, testID }: { value: Place; onChange: (p: Place) => void; testID: string }) {
  const cities = citiesOf(value.country);
  const listed = cities.includes(value.city);
  const [typing, setTyping] = useState(!!value.city && !listed);
  const districts = districtsOf(value.city);

  return (
    <View style={{ gap: space.lg }}>
      <Select testID={`${testID}.country`} label="Pays" value={value.country || null} placeholder="Choisis ton pays"
        onChange={(code) => { setTyping(false); onChange({ country: code, city: citiesOf(code)[0] ?? '', district: '' }); }}
        options={AFRICA.map((x) => ({ value: x.code, label: x.label }))} />
      <Select testID={`${testID}.city`} label="Ville" value={typing ? OTHER_CITY : value.city || null} placeholder="Choisis ta ville"
        onChange={(v) => {
          if (v === OTHER_CITY) { setTyping(true); onChange({ ...value, city: '', district: '' }); }
          else { setTyping(false); onChange({ ...value, city: v, district: '' }); }
        }}
        options={[...cities.map((x) => ({ value: x, label: x })), { value: OTHER_CITY, label: 'Autre ville…' }]} />
      {typing ? (
        <Field testID={`${testID}.cityText`} label="Nom de ta ville" value={value.city} maxLength={60}
          onChangeText={(t) => onChange({ ...value, city: t, district: '' })} />
      ) : null}
      {districts.length ? (
        <Select testID={`${testID}.district`} label="Commune" value={value.district || null} placeholder="Choisis ta commune"
          onChange={(d) => onChange({ ...value, district: d })}
          options={districts.map((d) => ({ value: d, label: d }))} />
      ) : (
        <Field testID={`${testID}.districtText`} label="Quartier (facultatif)" value={value.district} maxLength={60}
          onChangeText={(t) => onChange({ ...value, district: t })} />
      )}
    </View>
  );
}
