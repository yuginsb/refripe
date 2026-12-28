// OWNER: TRANSACTIONS (docs/APP-AGENTS.md). Implements MessagesRepo against Supabase (contract: docs/API-v4.md).
// my_conversations (view), messages (insert + realtime), chat-photos bucket, get_or_create_conversation,
// mark_conversation_read, notifications.
import { supabase } from '@/lib/supabase';
import { RepoError, type MessagesRepo } from '../repository';
import type { AppNotification, ChatMessage, Conversation } from '../types';
import { BUCKETS, rpc, throwIf, toPhoto, uid, uploadImage } from './shared';

type Row = Record<string, unknown>;
const CONVERSATION_COLUMNS = 'id,listing_id,other_user_id,last_message,last_message_at,unread_count';
const MESSAGE_COLUMNS = 'id,conversation_id,sender_id,text,created_at,photo_url';
const NOTIFICATION_COLUMNS = 'id,kind,title,body,created_at,read,listing_id,order_id,conversation_id';

const mapConversation = (r: Row): Conversation => ({
  id: r.id as string,
  listingId: (r.listing_id as string) ?? null,
  otherUserId: r.other_user_id as string,
  lastMessage: (r.last_message as string) ?? '',
  lastMessageAt: r.last_message_at as string,
  unreadCount: Number(r.unread_count ?? 0),
});

const mapMessage = (r: Row): ChatMessage => ({
  id: r.id as string,
  conversationId: r.conversation_id as string,
  senderId: r.sender_id as string,
  text: (r.text as string) ?? '',
  sentAt: r.created_at as string,
  photo: toPhoto(r.photo_url, BUCKETS.chat),
});

const mapNotification = (r: Row): AppNotification => ({
  id: r.id as string,
  kind: r.kind as AppNotification['kind'],
  title: (r.title as string) ?? '',
  body: (r.body as string) ?? '',
  createdAt: r.created_at as string,
  read: !!r.read,
  listingId: (r.listing_id as string) ?? null,
  orderId: (r.order_id as string) ?? null,
  conversationId: (r.conversation_id as string) ?? null,
});

function randomId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function supabaseMessages(): MessagesRepo {
  return {
    async conversations() {
      await uid();
      const { data, error } = await supabase().from('my_conversations').select(CONVERSATION_COLUMNS)
        .order('last_message_at', { ascending: false });
      throwIf(error);
      return (data ?? []).map((r) => mapConversation(r as Row));
    },
    async messages(conversationId) {
      const me = await uid();
      // Discussion effacée de mon côté : seuls les messages arrivés depuis restent visibles.
      const { data: conv } = await supabase().from('conversations')
        .select('user_a,cleared_at_a,cleared_at_b').eq('id', conversationId).maybeSingle();
      const c = conv as Row | null;
      const cleared = c ? ((c.user_a === me ? c.cleared_at_a : c.cleared_at_b) as string | null) : null;
      let q = supabase().from('messages').select(MESSAGE_COLUMNS).eq('conversation_id', conversationId);
      if (cleared) q = q.gt('created_at', cleared);
      const { data, error } = await q.order('created_at', { ascending: true }).limit(500);
      throwIf(error);
      return (data ?? []).map((r) => mapMessage(r as Row));
    },
    async clearConversation(conversationId) {
      const { error } = await supabase().rpc('clear_conversation', { p_conversation_id: conversationId });
      throwIf(error);
    },
    async send(conversationId, text) {
      const body = text.trim();
      if (!body) throw new RepoError('Écrivez un message.', 'empty');
      const me = await uid();
      const { data, error } = await supabase().from('messages')
        .insert({ conversation_id: conversationId, sender_id: me, text: body.slice(0, 2000) })
        .select(MESSAGE_COLUMNS).single();
      throwIf(error);
      return mapMessage(data as Row);
    },
    async sendPhoto(conversationId, photoUri) {
      const me = await uid();
      const path = await uploadImage(BUCKETS.chat, `${me}/${conversationId}/${randomId()}.jpg`, photoUri);
      const { data, error } = await supabase().from('messages')
        .insert({ conversation_id: conversationId, sender_id: me, text: '', photo_url: path })
        .select(MESSAGE_COLUMNS).single();
      if (error) {
        await supabase().storage.from(BUCKETS.chat).remove([path]).catch(() => {});
        throwIf(error);
      }
      return mapMessage(data as Row);
    },
    async conversationWith(userId, listingId) {
      const id = await rpc<string>('get_or_create_conversation', { p_other_user: userId, p_listing_id: listingId });
      const { data, error } = await supabase().from('my_conversations').select(CONVERSATION_COLUMNS).eq('id', id).maybeSingle();
      throwIf(error);
      if (!data) throw new RepoError('Conversation introuvable.', 'not_found');
      return mapConversation(data as Row);
    },
    async markRead(conversationId) {
      await rpc('mark_conversation_read', { p_conversation_id: conversationId });
    },
    async peerReadAt(conversationId) {
      return (await rpc<string | null>('conversation_peer_read_at', { p_conversation_id: conversationId })) ?? null;
    },
    subscribe(conversationId, onMessage) {
      let me: string | null = null;
      void uid().then((id) => { me = id; }).catch(() => {});
      const channel = supabase()
        .channel(`messages:${conversationId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
          (payload) => {
            const m = mapMessage(payload.new as Row);
            if (m.senderId !== me) onMessage(m);
          })
        .subscribe();
      return () => { void supabase().removeChannel(channel); };
    },
    async notifications() {
      await uid();
      const { data, error } = await supabase().from('notifications').select(NOTIFICATION_COLUMNS)
        .order('created_at', { ascending: false }).limit(100);
      throwIf(error);
      return (data ?? []).map((r) => mapNotification(r as Row));
    },
    async deleteNotification(id) {
      const { error } = await supabase().from('notifications').delete().eq('id', id);
      throwIf(error);
    },
    async registerPushToken(token, platform) {
      await rpc('register_push_token', { p_token: token, p_platform: platform });
    },
    async unregisterPushToken(token) {
      await rpc('unregister_push_token', { p_token: token });
    },
    async clearNotifications() {
      const me = await uid();
      const { error } = await supabase().from('notifications').delete().eq('user_id', me);
      throwIf(error);
    },
    async markNotificationsRead() {
      const me = await uid();
      const { error } = await supabase().from('notifications').update({ read: true }).eq('user_id', me).eq('read', false);
      throwIf(error);
    },
  };
}
