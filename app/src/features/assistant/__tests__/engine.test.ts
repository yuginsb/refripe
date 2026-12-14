import { reply } from '../engine';

const cases: [string, string][] = [
  ['Comment je paie ?', 'payer'],
  ['On peut payer avec Orange Money ?', 'payer'],
  ['c quoi les frais de livraison', 'livraison'],
  ['Comment vendre mes habits', 'vendre'],
  ['combien vous prenez de commission', 'commission'],
  ["l'article reçu est déchiré", 'litige'],
  ['je veux annuler ma commande', 'annuler'],
  ['quand est ce que je suis payé', 'paye-vendeur'],
  ['comment marche le parrainage', 'parrainage'],
  ['supprimer mon compte', 'supprimer-compte'],
  ['est-ce que c’est sûr ?', 'securite'],
  ['le vendeur me demande de payer en dehors', 'hors-app'],
  ['il y a une appli android ?', 'appli'],
  ['comment changer le prix de mon annonce', 'modifier-annonce'],
  ['je peux négocier ?', 'negocier'],
  ['mon paiement a échoué', 'paiement-echec'],
  ['comment trouver ma taille', 'taille'],
  ['Quels frais pour l’acheteur ?', 'frais-acheteur'],
  ['je veux parler à un humain', 'contact'],
  ['comment me rembourser', 'rembourse'],
];

describe('assistant', () => {
  it.each(cases)('%s → %s', (q, id) => {
    const r = reply(q);
    expect(r.kind === 'answer' ? r.answer.id : r.kind).toBe(id);
  });
  it('salue et ne répond pas au hors sujet', () => {
    expect(reply('Bonjour').kind).toBe('smalltalk');
    expect(reply('Quelle est la capitale du Japon ?').kind).toBe('unknown');
  });
});

describe('assistant, suite', () => {
  it.each([
    ["J'ai reçu l'article, je fais quoi ?", 'reception'],
    ['comment publier une annonce', 'vendre'],
    ['livraison à domicile possible ?', 'livraison'],
    ['quelles photos mettre', 'photos'],
    ['je peux vendre des contrefaçons ?', 'interdit'],
    ['comment bloquer quelqu’un', 'signaler'],
  ])('%s → %s', (q, id) => {
    const r = reply(q);
    expect(r.kind === 'answer' ? r.answer.id : r.kind).toBe(id);
  });
});

describe('copie pour le serveur', () => {
  it('est à jour (sinon : npm run assistant:sync)', () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const fs = require('fs') as { readFileSync(p: string, enc: string): string };
    const { knowledgeText } = require('../knowledge') as typeof import('../knowledge');
    const { HELP_MD, ABOUT_MD } = require('@/content/pages') as typeof import('@/content/pages');
    const file = fs.readFileSync(`${process.cwd()}/../supabase/functions/_shared/assistant_knowledge.ts`, 'utf8');
    expect(file).toContain(`export const KNOWLEDGE = ${JSON.stringify(knowledgeText(HELP_MD, ABOUT_MD))};`);
  });
});
