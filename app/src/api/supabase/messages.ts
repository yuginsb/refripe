// OWNER: see docs/APP-AGENTS.md. Implements MessagesRepo against Supabase (contract: docs/API-v4.md).
import type { MessagesRepo } from '../repository';
import { notImplemented } from '../stub';

export function supabaseMessages(): MessagesRepo {
  return notImplemented<MessagesRepo>('messages');
}
