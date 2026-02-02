import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';
import { getTranslations } from '@/lib/i18n/server';

interface TermsPageProps {
  params: Promise<{ lang: string }>;
}

const LAST_UPDATED = '2026-01-23';

export default async function TermsPage({ params }: TermsPageProps) {
  const { lang } = await params;
  const locale = lang as Locale;
  const { t } = await getTranslations(locale);

  const isNl = locale === 'nl';

  return (
    <main className="max-w-4xl mx-auto px-4 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-[var(--foreground)]">
          {t('legal.terms.title')}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {t('legal.lastUpdatedLabel')}: {LAST_UPDATED}
        </p>
      </div>

      <div className="prose prose-invert max-w-none">
        {isNl ? (
          <>
            <p>
              Deze Gebruiksvoorwaarden zijn van toepassing op uw gebruik van Immostory en
              de diensten voor het scrapen van vastgoedadvertenties, het genereren van
              video’s en gerelateerde automatisering.
            </p>

            <h2>1. Aanvaarding</h2>
            <p>
              Door een account aan te maken of onze diensten te gebruiken, gaat u akkoord
              met deze voorwaarden en met ons{' '}
              <Link href={`/${locale}/privacy`}>{t('legal.privacy.title')}</Link>.
            </p>

            <h2>2. Geschiktheid en account</h2>
            <p>
              U bent verantwoordelijk voor de juistheid van uw accountgegevens en voor
              het beveiligen van uw toegangstokens/wachtwoorden.
            </p>

            <h2>3. Toegestane gebruik en rechten op content</h2>
            <p>
              U mag alleen URL’s, teksten, afbeeldingen en andere materialen aanleveren
              waarvoor u de nodige rechten en toestemming heeft (bijvoorbeeld als
              makelaar, eigenaar of gemachtigde). U verklaart dat u gerechtigd bent om
              deze content te gebruiken voor scraping, verwerking en videoproductie.
            </p>

            <h2>4. Scraping van externe websites</h2>
            <p>
              ImmoStory haalt gegevens op van door u opgegeven vastgoed-URL's. Externe
              websites kunnen eigen voorwaarden hanteren; het is uw verantwoordelijkheid
              om na te gaan of uw gebruik conform die voorwaarden is.
            </p>

            <h2>5. AI-gegenereerde output</h2>
            <p>
              De verhaallijn, voice-over en ondertitels kunnen automatisch gegenereerd
              worden en kunnen fouten bevatten. U blijft verantwoordelijk voor controle
              en gebruik van de output vóór publicatie.
            </p>

            <h2>6. Verboden gebruik</h2>
            <ul>
              <li>Inbreuk op auteursrechten, databankrechten of privacyrechten.</li>
              <li>Misleidende of onwettige content of gebruik.</li>
              <li>Misbruik van de dienst (rate limits omzeilen, scraping op schaal, etc.).</li>
            </ul>

            <h2>7. Beschikbaarheid en beperkingen</h2>
            <p>
              We kunnen limieten instellen (bijv. dagelijks aantal jobs, maximale duur,
              maximale beelden) en functionaliteit wijzigen om de dienst betrouwbaar te houden.
            </p>

            <h2>8. Beëindiging</h2>
            <p>
              We kunnen accounts opschorten of beëindigen bij misbruik of schending van
              deze voorwaarden.
            </p>

            <h2>9. Aansprakelijkheid</h2>
            <p>
              Voor zover toegestaan door de wet, is Immostory niet aansprakelijk voor
              indirecte schade, gevolgschade of verlies van inkomsten voortvloeiend uit
              het gebruik van de dienst.
            </p>
          </>
        ) : (
          <>
            <p>
              These Terms of Service govern your use of Immostory and its services for
              scraping real-estate listing URLs, generating videos, and related
              automation features.
            </p>

            <h2>1. Acceptance</h2>
            <p>
              By creating an account or using the services, you agree to these terms
              and to our <Link href={`/${locale}/privacy`}>{t('legal.privacy.title')}</Link>.
            </p>

            <h2>2. Eligibility and account</h2>
            <p>
              You are responsible for keeping your account details accurate and for
              securing your access credentials.
            </p>

            <h2>3. Permitted use and rights to content</h2>
            <p>
              You may only submit URLs, text, images, and other materials that you are
              authorized to use. You represent that you have the necessary rights and
              permissions to allow Immostory to scrape, process, and generate video assets
              from that content.
            </p>

            <h2>4. Scraping of third-party websites</h2>
            <p>
              Immostory retrieves data from listing URLs you provide. Third-party websites
              may impose their own terms; it is your responsibility to ensure your use
              complies with those terms.
            </p>

            <h2>5. AI-generated output</h2>
            <p>
              The script, voice-over, and subtitles may be generated automatically and
              may contain errors. You remain responsible for reviewing the output
              before publishing or distributing it.
            </p>

            <h2>6. Prohibited use</h2>
            <ul>
              <li>Infringing copyrights, database rights, or privacy rights.</li>
              <li>Using the service for unlawful or misleading purposes.</li>
              <li>Abuse of the service (e.g., bypassing rate limits, large-scale scraping).</li>
            </ul>

            <h2>7. Availability and limitations</h2>
            <p>
              We may apply limits (e.g., daily job limits, max duration, max images) and
              change features to keep the service reliable and secure.
            </p>

            <h2>8. Termination</h2>
            <p>
              We may suspend or terminate accounts for abuse or violation of these terms.
            </p>

            <h2>9. Liability</h2>
            <p>
              To the maximum extent permitted by law, Immostory is not liable for indirect,
              incidental, or consequential damages arising from the use of the service.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

