import type { Repository } from '../repository';
import { supabaseAccount } from './account';
import { supabaseCatalog } from './catalog';
import { supabaseMessages } from './messages';
import { supabaseOffers } from './offers';
import { supabaseOrders } from './orders';
import { supabaseSelling } from './selling';

export function createSupabaseRepo(): Repository {
  return {
    ...supabaseAccount(), ...supabaseCatalog(), ...supabaseOffers(),
    ...supabaseOrders(), ...supabaseMessages(), ...supabaseSelling(),
  };
}
