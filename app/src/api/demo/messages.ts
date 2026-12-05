// OWNER: see docs/APP-AGENTS.md. Implements MessagesRepo on the in-memory DemoDB.
import type { MessagesRepo } from '../repository';
import { notImplemented } from '../stub';
import type { DemoDB } from './store';

export function demoMessages(_db: DemoDB): MessagesRepo {
  return notImplemented<MessagesRepo>('messages');
}

/** Adds this domain's demo data (called once at startup). */
export function seedMessages(_db: DemoDB): void {}
