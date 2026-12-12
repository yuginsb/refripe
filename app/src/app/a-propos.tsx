// Public page: à propos de ReFripe (idée, seconde main, applications, contact).
import { ABOUT_MD } from '@/content/pages';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="À propos de ReFripe" md={ABOUT_MD}
    description="ReFripe, la fripe d'Abidjan en ligne : seconde main entre particuliers, paiement protégé." />;
}
