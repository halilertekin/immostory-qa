import type { Locale } from '@/lib/i18n/config';
import { getTranslations } from '@/lib/i18n/server';

interface PrivacyPageProps {
  params: Promise<{ lang: string }>;
}

const LAST_UPDATED = '2026-01-23';

export default async function PrivacyPage({ params }: PrivacyPageProps) {
  const { lang } = await params;
  const locale = lang as Locale;
  const { t } = await getTranslations(locale);

  const isNl = locale === 'nl';

  return (
    <main className="max-w-4xl mx-auto px-4 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-[var(--foreground)]">
          {t('legal.privacy.title')}
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {t('legal.lastUpdatedLabel')}: {LAST_UPDATED}
        </p>
      </div>

      <div className="prose prose-invert max-w-none">
        {isNl ? (
          <>
            <p>
              Dit Privacybeleid beschrijft hoe Immostory persoonsgegevens verwerkt wanneer
              u onze diensten gebruikt.
            </p>

            <h2>1. Welke gegevens we verwerken</h2>
            <ul>
              <li>Accountgegevens: naam, e-mail, (gehashte) wachtwoorden.</li>
              <li>Gebruiksgegevens: job-status, timing/metadata, logs.</li>
              <li>
                Listinggegevens: gegevens die uit door u opgegeven URL’s worden gehaald
                (bijv. titel, beschrijving, beelden), inclusief ruwe scrape-data.
              </li>
              <li>Gegenereerde assets: script, audio, ondertitels en video-bestanden.</li>
            </ul>

            <h2>2. Doeleinden</h2>
            <ul>
              <li>Accountbeheer en authenticatie.</li>
              <li>Scraping/preview van listings en het genereren van video’s.</li>
              <li>Beveiliging, fraudepreventie en rate limiting.</li>
              <li>Productverbetering en troubleshooting.</li>
            </ul>

            <h2>3. Bewaartermijnen</h2>
            <p>
              We bewaren gegevens zolang nodig is voor de dienst. Scrape- en assetdata
              kunnen automatisch verwijderd worden na een ingestelde retentieperiode.
            </p>

            <h2>4. Delen met derden</h2>
            <p>
              Voor bepaalde functies gebruiken we externe verwerkers (bijv. AI en
              text-to-speech providers). We delen alleen wat nodig is om de dienst te
              leveren.
            </p>

            <h2>5. Uw rechten</h2>
            <p>
              Afhankelijk van toepasselijke wetgeving kunt u rechten hebben zoals inzage,
              correctie en verwijdering. Neem contact op via de kanalen die in de app
              of op de website vermeld staan.
            </p>

            <h2>6. Beveiliging</h2>
            <p>
              We nemen redelijke technische en organisatorische maatregelen om gegevens
              te beschermen, maar geen enkel systeem is 100% veilig.
            </p>
          </>
        ) : (
          <>
            <p>
              This Privacy Policy explains how Immostory processes personal data when you
              use our services.
            </p>

            <h2>1. Data we process</h2>
            <ul>
              <li>Account data: name, email, (hashed) passwords.</li>
              <li>Usage data: job status, timing/metadata, logs.</li>
              <li>
                Listing data: data scraped from listing URLs you provide (e.g., title,
                description, images), including raw scrape data.
              </li>
              <li>Generated assets: script, audio, subtitles, and video files.</li>
            </ul>

            <h2>2. Purposes</h2>
            <ul>
              <li>Account management and authentication.</li>
              <li>Listing scraping/preview and video generation.</li>
              <li>Security, fraud prevention, and rate limiting.</li>
              <li>Product improvement and troubleshooting.</li>
            </ul>

            <h2>3. Retention</h2>
            <p>
              We retain data as needed to provide the service. Scrape data and generated
              assets may be automatically deleted after configured retention periods.
            </p>

            <h2>4. Sharing with third parties</h2>
            <p>
              We use external processors for certain features (e.g., AI and text-to-speech
              providers). We only share what is necessary to deliver the service.
            </p>

            <h2>5. Your rights</h2>
            <p>
              Depending on applicable law, you may have rights such as access, correction,
              and deletion. Contact us via the support channels published in the app or
              on the website.
            </p>

            <h2>6. Security</h2>
            <p>
              We use reasonable technical and organizational measures to protect data,
              but no system is 100% secure.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

