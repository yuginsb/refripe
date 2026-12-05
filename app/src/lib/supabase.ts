import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { DEMO, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

let client: SupabaseClient | null = null;

/** The single Supabase client (PKCE flow: OAuth works the same on web, iOS and Android). Never used in demo mode. */
export function supabase(): SupabaseClient {
  if (DEMO) throw new Error('Supabase is not configured (demo mode)');
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
        flowType: 'pkce',
      },
    });
  }
  return client;
}

/** Public URL of a file in a Supabase Storage bucket (absolute URLs are returned unchanged). */
export function publicUrl(bucket: string, path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return supabase().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
