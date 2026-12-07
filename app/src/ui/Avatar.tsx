import { Image } from 'expo-image';
import { View } from 'react-native';

import type { Profile } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';
import { fonts } from '@/theme/tokens';

export function Avatar({ profile, size = 40 }: { profile: Pick<Profile, 'username' | 'avatarUrl'> | null | undefined; size?: number }) {
  const { c } = useTheme();
  const initial = (profile?.username ?? '?').slice(0, 1).toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.star, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {profile?.avatarUrl ? (
        <Image source={{ uri: profile.avatarUrl }} style={{ width: size, height: size }} />
      ) : (
        <Text style={{ fontFamily: fonts.semibold, fontSize: size * 0.42, color: '#15161A' }}>{initial}</Text>
      )}
    </View>
  );
}
