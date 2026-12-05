import { Image, type ImageStyle } from 'expo-image';
import { View, type StyleProp } from 'react-native';

import type { Photo as PhotoT } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { thumbColor } from '@/theme/tokens';

// Bundled demo photos (src/api/demo seed uses { asset: 'listing-N' }).
const ASSETS: Record<string, number> = {
  'listing-1': require('../../assets/demo/listing-1.jpg'),
  'listing-2': require('../../assets/demo/listing-2.jpg'),
  'listing-3': require('../../assets/demo/listing-3.jpg'),
  'listing-4': require('../../assets/demo/listing-4.jpg'),
  'listing-5': require('../../assets/demo/listing-5.jpg'),
  'listing-6': require('../../assets/demo/listing-6.jpg'),
  'listing-7': require('../../assets/demo/listing-7.jpg'),
  'listing-8': require('../../assets/demo/listing-8.jpg'),
  'listing-9': require('../../assets/demo/listing-9.jpg'),
};

export function photoSource(p: PhotoT | null | undefined) {
  if (!p) return null;
  if ('asset' in p) return ASSETS[p.asset] ?? null;
  return { uri: p.url };
}

/** A listing photo (remote or bundled) over a stable placeholder colour. */
export function Photo({ photo, id, style, alt }: { photo: PhotoT | null | undefined; id: string; style?: StyleProp<ImageStyle>; alt?: string }) {
  const { dark } = useTheme();
  const src = photoSource(photo);
  return (
    <View style={[{ backgroundColor: thumbColor(id, dark), overflow: 'hidden' }, style as object]}>
      {src ? (
        <Image source={src} accessibilityLabel={alt} contentFit="cover" transition={150} style={{ width: '100%', height: '100%' }} />
      ) : null}
    </View>
  );
}
