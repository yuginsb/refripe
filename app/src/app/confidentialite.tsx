// Public page: politique de confidentialité.
import { PRIVACY_MD, PRIVACY_UPDATED } from '@/content/legal';
import { LegalPage } from '@/features/legal/LegalPage';

export default function Route() {
  return <LegalPage title="Politique de confidentialité" updated={PRIVACY_UPDATED} md={PRIVACY_MD}
    description="Les données que ReFripe collecte, pourquoi, qui les voit et vos droits." />;
}
