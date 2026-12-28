// Public page: politique de confidentialité.
import { LEGAL_UPDATED, PRIVACY_MD } from '@/content/legal';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="Politique de confidentialité" updated={LEGAL_UPDATED} md={PRIVACY_MD}
    description="Les données que ReFripe collecte, pourquoi, qui les voit et vos droits." />;
}
