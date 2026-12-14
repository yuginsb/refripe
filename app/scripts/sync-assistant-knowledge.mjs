// Écrit la base de l'assistant pour l'Edge Function : npm run assistant:sync
// (Node 22 lit directement les fichiers .ts sans import.)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { knowledgeText } = await import(`${root}src/features/assistant/knowledge.ts`);
const { HELP_MD, ABOUT_MD } = await import(`${root}src/content/pages.ts`);

export const OUT = `${root}../supabase/functions/_shared/assistant_knowledge.ts`;
const body = `// Fichier écrit par app/scripts/sync-assistant-knowledge.mjs : ne pas modifier à la main.\n`
  + `export const KNOWLEDGE = ${JSON.stringify(knowledgeText(HELP_MD, ABOUT_MD))};\n`;
writeFileSync(OUT, body);
console.log(`assistant : ${OUT}`);
