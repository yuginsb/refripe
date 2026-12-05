// Item colours offered in the sell flow (article colours: the one place a hex is allowed in a screen).
export const ITEM_COLORS: { name: string; hex: string | null }[] = [
  { name: 'Noir', hex: '#15161A' },
  { name: 'Blanc', hex: '#FFFFFF' },
  { name: 'Gris', hex: '#9AA0A6' },
  { name: 'Beige', hex: '#E3D3B5' },
  { name: 'Marron', hex: '#7A4E2D' },
  { name: 'Rouge', hex: '#D32F2F' },
  { name: 'Rose', hex: '#F48FB1' },
  { name: 'Orange', hex: '#F57C00' },
  { name: 'Jaune', hex: '#FBC02D' },
  { name: 'Vert', hex: '#388E3C' },
  { name: 'Bleu', hex: '#1E63D6' },
  { name: 'Violet', hex: '#7B1FA2' },
  { name: 'Multicolore', hex: null },
];
/** Segments drawn for "Multicolore". */
export const MULTI = ['#D32F2F', '#FBC02D', '#388E3C', '#1E63D6'];
