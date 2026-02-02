import { Metadata } from 'next';
import { type Locale, defaultLocale } from '@/lib/i18n/config';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

interface LangLayoutProps {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: LangLayoutProps): Promise<Metadata> {
  const { lang } = await params;
  const locale = lang as Locale;

  const titles: Record<Locale, string> = {
    en: 'Immostory - Belgian Real Estate Automation',
    nl: 'Immostory - Belgische Automatisering Voor Onroerend Goed',
    fr: 'Immostory - Automatisation immobilière belge',
  };

  const descriptions: Record<Locale, string> = {
    en: 'AI-powered real estate video generation and social media automation platform',
    nl: 'AI-aangedreven videogeneratie voor onroerend goed en automatisering van social media',
    fr: 'Plateforme de génération de vidéos immobilières alimentée par l\'IA et d\'automatisation des réseaux sociaux',
  };

  return {
    title: titles[locale] || titles[defaultLocale],
    description: descriptions[locale] || descriptions[defaultLocale],
  };
}

export default async function LangLayout({ children, params }: LangLayoutProps) {
  const { lang } = await params;
  const locale = lang as Locale;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="pt-16">{children}</main>
      <Footer locale={locale} />
    </div>
  );
}
