// Picks photos for chat and disputes (library; works in the browser too). Returns local URIs ([] if cancelled).
import * as ImagePicker from 'expo-image-picker';

export async function pickPhotos(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit, quality: 0.7,
  });
  if (res.canceled) return [];
  return res.assets.slice(0, limit).map((a) => a.uri);
}
