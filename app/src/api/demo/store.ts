// In-memory database for demo mode (EXPO_PUBLIC_DEMO=1 or no backend configured) and unit tests.
// Seeded from the former Swift DemoSeed (same people, listings and photos). Each domain file adds its own
// seed in its `seedX(db)` function (orders, messages…), called once by demo/index.ts.
import type {
  AppConfig, AppNotification, ChatMessage, Conversation, DisputeReason, Listing, OfferThread, Order,
  Preferences, Profile, Review, UUID,
} from '../types';

const hex = (kind: string, n: number) => `${kind}000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
export const ids = {
  listing: (n: number) => hex('a0', n),
  awa: hex('b0', 1),          // signed-in user in demo mode
  karim: hex('b0', 2),
  sneak: hex('b0', 3),
  fatou: hex('b0', 4),
  second: hex('b0', 5),
  fatouK: hex('b0', 6),
  order: (n: number) => hex('c0', n),
  conversation: (n: number) => hex('d0', n),
  thread: (n: number) => hex('e0', n),
  notification: (n: number) => hex('f0', n),
  review: (n: number) => hex('90', n),
};
/** Demo sign-in: any e-mail, code below, signs in as Awa. */
export const DEMO_OTP = '123456';

export function uuid(): string {
  // RFC 4122 v4-shaped, good enough for demo data.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export interface DemoDB {
  now: () => Date;
  me: UUID | null;
  profiles: Record<UUID, Profile>;
  preferences: Record<UUID, Preferences>;
  paymentPhones: Record<UUID, string>;
  listings: Listing[];
  favorites: Record<UUID, UUID[]>;
  views: { listingId: UUID; userId: UUID | null; at: string }[];
  threads: OfferThread[];
  orders: Order[];
  disputes: Record<UUID, { reason: DisputeReason; details: string; photos: string[]; openedAt: string }>;
  conversations: (Conversation & { userIds: [UUID, UUID] })[];
  messages: Record<UUID, ChatMessage[]>;
  notifications: Record<UUID, AppNotification[]>;
  reviews: Review[];
  blocks: { blocker: UUID; blocked: UUID }[];
  reports: { reporter: UUID; listingId?: UUID; userId?: UUID; reason: string; details: string }[];
  config: AppConfig;
}

export function createDB(now: () => Date = () => new Date()): DemoDB {
  const t = now().getTime();
  const ago = (h: number) => new Date(t - h * 3600_000).toISOString();
  const months = (m: number) => new Date(t - m * 30.44 * 86400_000).toISOString();
  const person = (id: UUID, username: string, firstName: string, city: string, district: string,
    verified: boolean, rating: number, salesCount: number, m: number, response: number | null, reviewCount: number): Profile =>
    ({ id, username, firstName, country: city === 'Dakar' ? 'SN' : 'CI', sex: (['Karim', 'Ibrahim', 'Moussa', 'Kofi', 'Yao'].includes(firstName) ? 'm' : 'f') as Profile['sex'], city, district, avatarUrl: null, verified, rating, reviewCount, salesCount, responseTimeMinutes: response, memberSince: months(m) });
  const people = [
    person(ids.awa, 'Awa_Style225', 'Awa', 'Abidjan', 'Cocody', true, 4.8, 127, 8, 10, 10),
    person(ids.karim, 'Karim_Fripe', 'Karim', 'Abidjan', 'Plateau', false, 4.4, 31, 2, 45, 9),
    person(ids.sneak, 'SneakDak', 'Ibrahim', 'Abidjan', 'Yopougon', true, 4.9, 340, 12, 15, 86),
    person(ids.fatou, 'Fatou_Elegance', 'Fatou', 'Dakar', 'Plateau', true, 5.0, 58, 5, 20, 14),
    person(ids.second, 'SecondLook.sn', 'Ndèye', 'Dakar', 'Almadies', true, 4.7, 212, 11, 30, 41),
    person(ids.fatouK, 'Fatou_K', 'Fatou', 'Abidjan', 'Riviera', false, 4.6, 3, 3, 60, 2),
  ];

  const L = (n: number, p: Partial<Listing> & Pick<Listing, 'title' | 'description' | 'price' | 'itemType' | 'sizeType' | 'sizeValue' | 'sizeLabel' | 'district' | 'city' | 'sellerId' | 'condition' | 'brand' | 'color' | 'views' | 'negotiable' | 'gender' | 'deliveryMethods'>, hoursAgo: number, extraPhotos: number[] = []): Listing => ({
    id: ids.listing(n), oldPrice: null, defectLevel: 'none', defectComment: null,
    photos: [{ asset: `listing-${n}` }, ...extraPhotos.map((k) => ({ asset: `listing-${k}` }))],
    favoritesCount: Math.max(3, Math.floor(p.views / 9)), minOffer: null, status: 'active',
    createdAt: ago(hoursAgo), reservedUntil: null, reservedFor: null, ...p,
  });
  const listings: Listing[] = [
    L(1, { title: 'Robe wax imprimé, motif Ankara', description: 'Robe en pagne wax authentique, coupe cintrée, portée 3 fois seulement. Fermeture éclair dos en bon état. Idéale pour une cérémonie ou une sortie.', price: 4500, itemType: 'robe', sizeType: 'haut', sizeValue: 'M', sizeLabel: 'Taille M', district: 'Cocody', city: 'Abidjan', sellerId: ids.awa, condition: 'very_good', brand: 'Wax local', color: 'Multicolore', views: 132, negotiable: true, minOffer: 3500, gender: 'femme', deliveryMethods: ['main_propre', 'yango'] }, 2, [7]),
    L(2, { title: 'Chemise vintage à carreaux', description: 'Chemise en flanelle, léger bouloché sur une manche mais aucune tache. Parfaite pour un look décontracté.', price: 2000, itemType: 'chemise', sizeType: 'haut', sizeValue: 'L', sizeLabel: 'Taille L', district: 'Plateau', city: 'Abidjan', sellerId: ids.karim, condition: 'good', defectLevel: 'minor', defectComment: 'Léger bouloché sur une manche', brand: 'Vintage', color: 'Bleu', views: 54, negotiable: false, gender: 'homme', deliveryMethods: ['main_propre'] }, 5),
    L(3, { title: 'Baskets Nike Air', description: "Semelle encore marquée, quelques traces d'usure sur le talon, cuir nettoyé récemment.", price: 8000, itemType: 'chaussures', sizeType: 'chaussures', sizeValue: '42', sizeLabel: 'Pointure 42', district: 'Yopougon', city: 'Abidjan', sellerId: ids.sneak, condition: 'good', defectLevel: 'minor', defectComment: "Traces d'usure sur le talon", brand: 'Nike', color: 'Blanc', views: 301, negotiable: true, minOffer: 6000, gender: 'homme', deliveryMethods: ['main_propre', 'yango'] }, 9),
    L(4, { title: 'Boubou traditionnel brodé', description: 'Boubou brodé main, porté une seule fois pour un mariage. Tissu bazin riche.', price: 10000, oldPrice: 12000, itemType: 'robe', sizeType: 'unique', sizeValue: '', sizeLabel: 'Taille unique', district: 'Plateau', city: 'Dakar', sellerId: ids.fatou, condition: 'excellent', brand: 'Bazin', color: 'Blanc', views: 214, negotiable: true, minOffer: 8000, gender: 'femme', deliveryMethods: ['yango'] }, 20),
    L(5, { title: 'Jean mom fit taille haute', description: 'Denim épais, coupe mom fit tendance, taille haute confortable.', price: 3000, itemType: 'jean', sizeType: 'pantalon', sizeValue: '38', sizeLabel: 'Taille 38', district: 'Marcory', city: 'Abidjan', sellerId: ids.awa, condition: 'very_good', brand: '', color: 'Bleu', views: 76, negotiable: false, gender: 'femme', deliveryMethods: ['main_propre', 'yango'] }, 28),
    L(6, { title: 'Sac à main cuir vintage', description: 'Cuir véritable, patine du temps qui donne du caractère, fermoir en bon état.', price: 6500, itemType: 'sac', sizeType: 'unique', sizeValue: '', sizeLabel: 'Taille unique', district: 'Almadies', city: 'Dakar', sellerId: ids.second, condition: 'good', brand: 'Vintage', color: 'Marron', views: 98, negotiable: true, minOffer: 5000, gender: 'femme', deliveryMethods: ['main_propre', 'yango'] }, 34),
    L(7, { title: 'Robe en wax pour fille, 4 ans', description: 'Petite robe en pagne wax, portée pour deux baptêmes. Coupe évasée, confortable pour jouer.', price: 2500, itemType: 'robe', sizeType: 'enfant', sizeValue: '4 ans', sizeLabel: '4 ans', district: 'Cocody', city: 'Abidjan', sellerId: ids.awa, condition: 'very_good', brand: 'Wax local', color: 'Multicolore', views: 88, negotiable: true, minOffer: 1800, gender: 'enfant', deliveryMethods: ['main_propre', 'yango'] }, 50),
    L(8, { title: 'Ensemble t-shirt et short, 6 ans', description: "Ensemble coton pour garçon. Le t-shirt a légèrement passé au lavage, le short est comme neuf.", price: 1500, itemType: 'ensemble', sizeType: 'enfant', sizeValue: '6 ans', sizeLabel: '6 ans', district: 'Yopougon', city: 'Abidjan', sellerId: ids.karim, condition: 'good', brand: '', color: 'Rouge', views: 41, negotiable: false, gender: 'enfant', deliveryMethods: ['main_propre'] }, 74),
    L(9, { title: 'Pyjama bébé et chaussons, 0-3 mois', description: 'Pyjama en coton doux porté trois semaines. Lavé et repassé, vendu avec les chaussons assortis.', price: 2000, itemType: 'ensemble', sizeType: 'enfant', sizeValue: '0-3 mois', sizeLabel: '0-3 mois', district: 'Plateau', city: 'Dakar', sellerId: ids.fatou, condition: 'excellent', brand: '', color: 'Jaune', views: 63, negotiable: true, minOffer: 1500, gender: 'bebe', deliveryMethods: ['yango'] }, 100),
  ];

  return {
    now,
    me: null,
    profiles: Object.fromEntries(people.map((p) => [p.id, p])),
    preferences: { [ids.awa]: { categories: ['femme'], sizes: { haut: 'M', pantalon: '38', chaussures: '40' }, onboardingCompleted: true } },
    paymentPhones: { [ids.awa]: '+2250707070707' },
    listings,
    favorites: { [ids.awa]: [ids.listing(4), ids.listing(3)] },
    views: [],
    threads: [],
    orders: [],
    disputes: {},
    conversations: [],
    messages: {},
    notifications: {},
    reviews: [],
    blocks: [],
    reports: [],
    config: {
      commissionRate: 0.05, minPhotos: 2, maxPhotos: 8, escrowHours: 72, reservationHours: 2,
      deliveryFees: { main_propre: 0, relais: 1000, yango: 2500 },
      buyerFeeRate: 0.03, buyerFeeMin: 150,
      referral: { enabled: true, sellerSales: 3, perkDays: 60, minOrder: 2000, monthlyCap: 10 }, paymentNetworkChoice: false,
    },
  };
}

/** Simulated network latency, so loading states are exercised. */
export const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms));

export function requireMe(db: DemoDB): UUID {
  if (!db.me) throw new Error('Connectez-vous pour continuer.');
  return db.me;
}
