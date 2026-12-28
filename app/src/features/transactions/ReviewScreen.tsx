// "Votre avis" modal: 5 stars + comment → submitReview (once per order).
import { useRouter } from 'expo-router';
import { useRouteParams } from '@/lib/routeRef';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { repo } from '@/api';
import type { Order, Profile } from '@/api/types';
import { notify } from '@/lib/confirm';
import { space } from '@/theme/tokens';
import { Avatar, Button, Field, Screen, Text, useToast } from '@/ui';

import { StarRating } from './components';

const WORDS = ['', 'Décevant', 'Bof', 'Correct', 'Bien', 'Parfait'];

export function ReviewScreen() {
  const { orderId } = useRouteParams<{ orderId: string }>();
  const router = useRouter();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [seller, setSeller] = useState<Profile | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    repo.order(orderId).then((o) => { setOrder(o); return repo.profile(o.sellerId); }).then(setSeller).catch(() => {});
  }, [orderId]);

  const publish = async () => {
    setBusy(true);
    try {
      await repo.submitReview(orderId, rating, comment);
      toast('Merci pour votre avis');
      router.back();
    } catch (e) { notify('Oups', e instanceof Error ? e.message : undefined); } finally { setBusy(false); }
  };

  return (
    <Screen edges={['bottom']} bottom={<Button title="Publier" onPress={publish} loading={busy} disabled={rating === 0} testID="review.publish" />}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: space.xl }}>
        <Avatar profile={seller} size={64} />
        <Text variant="title3" center>{seller ? `Votre avis sur ${seller.username}` : ' '}</Text>
        {order ? <Text variant="callout" tone="dim" center numberOfLines={1}>{order.listingTitle}</Text> : null}
      </View>
      <StarRating value={rating} onChange={setRating} size={40} />
      <Text variant="callout" tone="dim" center style={{ marginTop: 8, minHeight: 20 }}>{WORDS[rating]}</Text>
      <View style={{ marginTop: space.xl }}>
        <Field testID="review.comment" label="Commentaire" value={comment} onChangeText={setComment} multiline maxLength={500} placeholder="Article, échange, remise…" style={{ minHeight: 96, textAlignVertical: 'top' }} />
      </View>
    </Screen>
  );
}
