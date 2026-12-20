// Africa: the 54 countries, their main cities and, where we know them, the communes / districts.
// A city without a list takes a free « Quartier » field; « Autre ville » takes a free city name.

export interface Country { code: string; label: string; dial: string; cities: CityInfo[] }
export interface CityInfo { name: string; districts?: string[] }

const range = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const arr = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}${i === 0 ? 'er' : 'e'} arrondissement`);
const C = (name: string, districts?: string[]): CityInfo => ({ name, districts });

export const AFRICA: Country[] = [
  { code: 'ZA', label: 'Afrique du Sud', dial: '27', cities: [C('Johannesburg'), C('Le Cap'), C('Durban'), C('Pretoria'), C('Port Elizabeth')] },
  { code: 'DZ', label: 'Algérie', dial: '213', cities: [C('Alger'), C('Oran'), C('Constantine'), C('Annaba'), C('Blida')] },
  { code: 'AO', label: 'Angola', dial: '244', cities: [C('Luanda'), C('Huambo'), C('Benguela'), C('Lobito')] },
  { code: 'BJ', label: 'Bénin', dial: '229', cities: [C('Cotonou', arr(13)), C('Porto-Novo'), C('Abomey-Calavi'), C('Parakou'), C('Bohicon')] },
  { code: 'BW', label: 'Botswana', dial: '267', cities: [C('Gaborone'), C('Francistown')] },
  { code: 'BF', label: 'Burkina Faso', dial: '226', cities: [C('Ouagadougou', range('Arrondissement ', 12)), C('Bobo-Dioulasso'), C('Koudougou'), C('Ouahigouya')] },
  { code: 'BI', label: 'Burundi', dial: '257', cities: [C('Bujumbura'), C('Gitega')] },
  { code: 'CM', label: 'Cameroun', dial: '237', cities: [C('Douala', ['Douala I', 'Douala II', 'Douala III', 'Douala IV', 'Douala V']), C('Yaoundé', ['Yaoundé I', 'Yaoundé II', 'Yaoundé III', 'Yaoundé IV', 'Yaoundé V', 'Yaoundé VI', 'Yaoundé VII']), C('Bafoussam'), C('Garoua'), C('Bamenda'), C('Kribi')] },
  { code: 'CV', label: 'Cap-Vert', dial: '238', cities: [C('Praia'), C('Mindelo')] },
  { code: 'CF', label: 'Centrafrique', dial: '236', cities: [C('Bangui'), C('Berbérati')] },
  { code: 'KM', label: 'Comores', dial: '269', cities: [C('Moroni'), C('Mutsamudu')] },
  { code: 'CG', label: 'Congo', dial: '242', cities: [C('Brazzaville', ['Makélékélé', 'Bacongo', 'Poto-Poto', 'Moungali', 'Ouenzé', 'Talangaï', 'Mfilou', 'Madibou', 'Djiri']), C('Pointe-Noire'), C('Dolisie')] },
  { code: 'CI', label: "Côte d'Ivoire", dial: '225', cities: [C('Abidjan', ['Abobo', 'Adjamé', 'Anyama', 'Attécoubé', 'Bingerville', 'Cocody', 'Koumassi', 'Marcory', 'Plateau', 'Port-Bouët', 'Riviera', 'Songon', 'Treichville', 'Yopougon']), C('Bouaké'), C('Yamoussoukro'), C('San-Pédro'), C('Daloa'), C('Korhogo'), C('Grand-Bassam'), C('Man')] },
  { code: 'DJ', label: 'Djibouti', dial: '253', cities: [C('Djibouti')] },
  { code: 'EG', label: 'Égypte', dial: '20', cities: [C('Le Caire'), C('Alexandrie'), C('Gizeh')] },
  { code: 'ER', label: 'Érythrée', dial: '291', cities: [C('Asmara')] },
  { code: 'SZ', label: 'Eswatini', dial: '268', cities: [C('Mbabane'), C('Manzini')] },
  { code: 'ET', label: 'Éthiopie', dial: '251', cities: [C('Addis-Abeba'), C('Dire Dawa'), C('Bahir Dar')] },
  { code: 'GA', label: 'Gabon', dial: '241', cities: [C('Libreville', arr(6)), C('Port-Gentil'), C('Franceville'), C('Owendo')] },
  { code: 'GM', label: 'Gambie', dial: '220', cities: [C('Banjul'), C('Serekunda')] },
  { code: 'GH', label: 'Ghana', dial: '233', cities: [C('Accra'), C('Kumasi'), C('Tamale'), C('Takoradi'), C('Cape Coast')] },
  { code: 'GN', label: 'Guinée', dial: '224', cities: [C('Conakry', ['Kaloum', 'Dixinn', 'Matam', 'Ratoma', 'Matoto']), C('Kankan'), C('Nzérékoré'), C('Kindia'), C('Labé')] },
  { code: 'GQ', label: 'Guinée équatoriale', dial: '240', cities: [C('Malabo'), C('Bata')] },
  { code: 'GW', label: 'Guinée-Bissau', dial: '245', cities: [C('Bissau')] },
  { code: 'KE', label: 'Kenya', dial: '254', cities: [C('Nairobi'), C('Mombasa'), C('Kisumu'), C('Nakuru')] },
  { code: 'LS', label: 'Lesotho', dial: '266', cities: [C('Maseru')] },
  { code: 'LR', label: 'Liberia', dial: '231', cities: [C('Monrovia')] },
  { code: 'LY', label: 'Libye', dial: '218', cities: [C('Tripoli'), C('Benghazi')] },
  { code: 'MG', label: 'Madagascar', dial: '261', cities: [C('Antananarivo'), C('Toamasina'), C('Mahajanga'), C('Antsirabe')] },
  { code: 'MW', label: 'Malawi', dial: '265', cities: [C('Lilongwe'), C('Blantyre')] },
  { code: 'ML', label: 'Mali', dial: '223', cities: [C('Bamako', ['Commune I', 'Commune II', 'Commune III', 'Commune IV', 'Commune V', 'Commune VI']), C('Sikasso'), C('Ségou'), C('Mopti'), C('Kayes')] },
  { code: 'MA', label: 'Maroc', dial: '212', cities: [C('Casablanca'), C('Rabat'), C('Marrakech'), C('Fès'), C('Tanger'), C('Agadir')] },
  { code: 'MU', label: 'Maurice', dial: '230', cities: [C('Port-Louis'), C('Curepipe')] },
  { code: 'MR', label: 'Mauritanie', dial: '222', cities: [C('Nouakchott'), C('Nouadhibou')] },
  { code: 'MZ', label: 'Mozambique', dial: '258', cities: [C('Maputo'), C('Beira'), C('Nampula')] },
  { code: 'NA', label: 'Namibie', dial: '264', cities: [C('Windhoek')] },
  { code: 'NE', label: 'Niger', dial: '227', cities: [C('Niamey', ['Niamey I', 'Niamey II', 'Niamey III', 'Niamey IV', 'Niamey V']), C('Zinder'), C('Maradi'), C('Agadez')] },
  { code: 'NG', label: 'Nigeria', dial: '234', cities: [C('Lagos'), C('Abuja'), C('Kano'), C('Ibadan'), C('Port Harcourt'), C('Benin City')] },
  { code: 'UG', label: 'Ouganda', dial: '256', cities: [C('Kampala'), C('Entebbe')] },
  { code: 'CD', label: 'RD Congo', dial: '243', cities: [C('Kinshasa', ['Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu', 'Kimbanseke', 'Kinshasa', 'Kintambo', 'Kisenso', 'Lemba', 'Limete', 'Lingwala', 'Makala', 'Maluku', 'Masina', 'Matete', 'Mont-Ngafula', 'Ndjili', 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', 'Nsele', 'Selembao']), C('Lubumbashi'), C('Mbuji-Mayi'), C('Kisangani'), C('Goma'), C('Bukavu')] },
  { code: 'RW', label: 'Rwanda', dial: '250', cities: [C('Kigali'), C('Huye')] },
  { code: 'ST', label: 'São Tomé-et-Principe', dial: '239', cities: [C('São Tomé')] },
  { code: 'SN', label: 'Sénégal', dial: '221', cities: [C('Dakar', ['Almadies', 'Fann', 'Grand Dakar', 'HLM', 'Liberté', 'Médina', 'Mermoz', 'Ouakam', 'Parcelles Assainies', 'Plateau', 'Point E', 'Sacré-Cœur', 'Yoff']), C('Pikine'), C('Guédiawaye'), C('Rufisque'), C('Thiès'), C('Saint-Louis'), C('Touba'), C('Mbour'), C('Ziguinchor'), C('Kaolack')] },
  { code: 'SC', label: 'Seychelles', dial: '248', cities: [C('Victoria')] },
  { code: 'SL', label: 'Sierra Leone', dial: '232', cities: [C('Freetown')] },
  { code: 'SO', label: 'Somalie', dial: '252', cities: [C('Mogadiscio'), C('Hargeisa')] },
  { code: 'SD', label: 'Soudan', dial: '249', cities: [C('Khartoum'), C('Omdourman')] },
  { code: 'SS', label: 'Soudan du Sud', dial: '211', cities: [C('Djouba')] },
  { code: 'TZ', label: 'Tanzanie', dial: '255', cities: [C('Dar es Salaam'), C('Dodoma'), C('Arusha'), C('Zanzibar')] },
  { code: 'TD', label: 'Tchad', dial: '235', cities: [C("N'Djaména"), C('Moundou'), C('Abéché')] },
  { code: 'TG', label: 'Togo', dial: '228', cities: [C('Lomé', ['Adidogomé', 'Agoè', 'Baguida', 'Bè', 'Hédzranawoé', 'Kodjoviakopé', 'Nyékonakpoè', 'Tokoin']), C('Kara'), C('Sokodé'), C('Kpalimé')] },
  { code: 'TN', label: 'Tunisie', dial: '216', cities: [C('Tunis'), C('Sfax'), C('Sousse')] },
  { code: 'ZM', label: 'Zambie', dial: '260', cities: [C('Lusaka'), C('Ndola'), C('Kitwe')] },
  { code: 'ZW', label: 'Zimbabwe', dial: '263', cities: [C('Harare'), C('Bulawayo')] },
];

/** Offered for a city that isn't in the list: the person types it. */
export const OTHER_CITY = '__autre__';

/** Countries open for sign-up (payments work in Côte d'Ivoire first). Add a code here to open a country. */
export const OPEN_COUNTRIES: string[] = ['CI'];

/** Drapeau d'un pays à partir de son code ISO (« CI » donne 🇨🇮), sans image ni dépendance. */
export const flagOf = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '';

export const countryOf = (code: string | null | undefined) => AFRICA.find((x) => x.code === code);
export const countryLabel = (code: string | null | undefined) => countryOf(code)?.label ?? code ?? '';
export const citiesOf = (code: string | null | undefined): string[] => countryOf(code)?.cities.map((x) => x.name) ?? [];
/** Communes of a city, or [] when we have no list (then « Quartier » is free text). */
export function districtsOf(city: string | null | undefined): string[] {
  for (const k of AFRICA) {
    const c = k.cities.find((x) => x.name === city);
    if (c) return c.districts ?? [];
  }
  return [];
}
/** Country code of a listed city (first match), else null. */
export function countryOfCity(city: string | null | undefined): string | null {
  return AFRICA.find((k) => k.cities.some((x) => x.name === city))?.code ?? null;
}
export const dialCode = (code: string | null | undefined) => countryOf(code)?.dial ?? '';
