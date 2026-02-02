/**
 * Test Script: Duration Flow Diagnostic
 * 
 * Tests the video generation duration calculation flow
 * to identify where duration issues might occur.
 * 
 * Usage:
 *   npx ts-node scripts/test-duration-flow.ts
 *   OR
 *   pnpm tsx scripts/test-duration-flow.ts
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '..', '.env') });

console.log('='.repeat(60));
console.log('DakDak Video Pipeline - Duration Flow Diagnostic');
console.log('='.repeat(60));

// Test 1: Check environment configuration
console.log('\n📋 Step 1: Environment Configuration');
console.log('-'.repeat(40));

const envVars = {
  'OPENROUTER_API_KEY': process.env.OPENROUTER_API_KEY ? '✅ Set' : '❌ Missing',
  'ELEVENLABS_API_KEY': process.env.ELEVENLABS_API_KEY ? '✅ Set' : '❌ Missing',
  'GOOGLE_TTS_CREDENTIALS_JSON': process.env.GOOGLE_TTS_CREDENTIALS_JSON ? '✅ Set' : '❌ Missing',
  'TTS_PROVIDER': process.env.TTS_PROVIDER || '(default: elevenlabs)',
  'JOB_MIN_DURATION': process.env.JOB_MIN_DURATION || '30',
  'JOB_MAX_DURATION': process.env.JOB_MAX_DURATION || '180',
  'JOB_DEFAULT_DURATION': process.env.JOB_DEFAULT_DURATION || '45',
};

for (const [key, value] of Object.entries(envVars)) {
  console.log(`  ${key}: ${value}`);
}

// Test 2: Duration calculation logic
console.log('\n📊 Step 2: Duration Calculation Logic');
console.log('-'.repeat(40));

const WPM = {
  en: 150,
  nl: 140,
  fr: 145,
};

const testDurations = [30, 45, 60, 90];
const testLanguages: Array<'en' | 'nl' | 'fr'> = ['nl', 'en', 'fr'];

for (const duration of testDurations) {
  console.log(`\n  🎬 For ${duration} second video:`);
  for (const lang of testLanguages) {
    const wpm = WPM[lang];
    const targetWords = Math.round((duration / 60) * wpm);
    console.log(`    ${lang.toUpperCase()}: ${targetWords} words needed (${wpm} WPM)`);
  }
}

// Test 3: Check if fallback script would be too short
console.log('\n⚠️  Step 3: Fallback Script Analysis (UPDATED VERSION)');
console.log('-'.repeat(40));

// Updated fallback scripts (longer, ~120+ words to support 45s+ videos)
const sampleFallbackScripts = {
  nl: `Welkom bij deze prachtige woning in het hart van Brussel. Een unieke kans om uw droomwoning te ontdekken in een van de beste locaties van de regio. De vraagprijs bedraagt €350.000. Deze bijzondere woning biedt 3 ruime slaapkamers, 2 moderne badkamers, maar liefst 150 vierkante meter woonoppervlakte. Met een uitstekend energielabel B bent u verzekerd van lage energiekosten en duurzaam woongenot voor de komende jaren. Bijzondere kenmerken zijn onder andere garage, tuin, centrale verwarming, moderne keuken. Perfecte details die deze woning uniek maken. De locatie in Brussel biedt uitstekende bereikbaarheid, goede scholen, winkels en alle voorzieningen op loopafstand. Ideaal voor gezinnen en professionals. Mis deze unieke kans niet en maak vandaag nog een afspraak. Neem contact met ons op voor een vrijblijvende bezichtiging.`,
  en: `Welcome to this stunning property in the heart of Brussels. A unique opportunity to discover your dream home in one of the region's most desirable locations. Priced at €350,000, this exceptional property offers 3 spacious bedrooms, 2 modern bathrooms, an impressive 150 square meters of living space. With an excellent energy rating of B, you can enjoy low energy costs and sustainable living for years to come. Special features include garage, garden, central heating, modern kitchen. Perfect details that make this property truly unique. The location in Brussels offers excellent accessibility, good schools, shops, and all amenities within walking distance. Perfect for families and professionals alike. Don't miss this unique opportunity and make an appointment today. Contact us now for a no-obligation viewing.`,
  fr: `Bienvenue dans cette magnifique propriété au cœur de Bruxelles. Une opportunité unique de découvrir la maison de vos rêves dans l'un des meilleurs emplacements de la région. Proposée à €350.000, cette propriété exceptionnelle offre 3 chambres spacieuses, 2 salles de bain modernes, pas moins de 150 mètres carrés de surface habitable. Avec une excellente étiquette énergétique B, profitez de faibles coûts énergétiques et d'un habitat durable pour les années à venir. Les caractéristiques particulières comprennent garage, jardin, chauffage central, cuisine moderne. Des détails parfaits qui rendent cette propriété vraiment unique. L'emplacement à Bruxelles offre une excellente accessibilité, de bonnes écoles, des commerces et toutes les commodités à proximité. Parfait pour les familles et les professionnels. Ne manquez pas cette opportunité unique et prenez rendez-vous dès aujourd'hui. Contactez-nous maintenant pour une visite sans engagement.`,
};

for (const [lang, script] of Object.entries(sampleFallbackScripts)) {
  const wordCount = script.split(/\s+/).filter(Boolean).length;
  const wpm = WPM[lang as keyof typeof WPM];
  const estimatedDuration = Math.round((wordCount / wpm) * 60);
  
  console.log(`\n  ${lang.toUpperCase()} Fallback Script:`);
  console.log(`    Words: ${wordCount}`);
  console.log(`    Estimated Duration: ${estimatedDuration}s`);
  console.log(`    For 45s video: ${wordCount < 105 ? '❌ Too short!' : '✅ OK'}`);
}

// Test 4: Google TTS chunk splitting
console.log('\n🔧 Step 4: Google TTS Chunk Splitting');
console.log('-'.repeat(40));

function splitTextForGoogleTTS(text: string, maxChars: number): string[] {
  if (!text || text.length === 0) return [];
  if (text.length <= maxChars) return [text.trim()];

  const chunks: string[] = [];
  let remaining = text.trim();

  while (remaining.length > 0) {
    if (remaining.length <= maxChars) {
      chunks.push(remaining);
      break;
    }

    let splitAt = -1;
    const searchRange = remaining.slice(0, maxChars);

    const sentenceEnd = Math.max(
      searchRange.lastIndexOf('. '),
      searchRange.lastIndexOf('! '),
      searchRange.lastIndexOf('? ')
    );
    if (sentenceEnd > maxChars * 0.3) {
      splitAt = sentenceEnd + 2;
    }

    if (splitAt === -1) {
      const commaPos = searchRange.lastIndexOf(', ');
      if (commaPos > maxChars * 0.3) {
        splitAt = commaPos + 2;
      }
    }

    if (splitAt === -1) {
      const spacePos = searchRange.lastIndexOf(' ');
      if (spacePos > 0) {
        splitAt = spacePos + 1;
      }
    }

    if (splitAt === -1) {
      splitAt = maxChars;
    }

    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  return chunks.filter(c => c.length > 0);
}

const longText = sampleFallbackScripts.nl;
const chunks = splitTextForGoogleTTS(longText, 190);

console.log(`  Original text: ${longText.length} chars`);
console.log(`  Split into ${chunks.length} chunks:`);
chunks.forEach((chunk, i) => {
  console.log(`    Chunk ${i + 1}: ${chunk.length} chars - "${chunk.slice(0, 50)}..."`);
});

// Test 5: Recommendations
console.log('\n💡 Step 5: Recommendations');
console.log('-'.repeat(40));

const recommendations: string[] = [];

if (!process.env.OPENROUTER_API_KEY) {
  recommendations.push('Set OPENROUTER_API_KEY for story generation');
}
if (!process.env.ELEVENLABS_API_KEY && !process.env.GOOGLE_TTS_CREDENTIALS_JSON) {
  recommendations.push('Set ELEVENLABS_API_KEY or GOOGLE_TTS_CREDENTIALS_JSON for TTS');
}

if (recommendations.length === 0) {
  console.log('  ✅ All critical configurations are in place!');
} else {
  recommendations.forEach(rec => console.log(`  ⚠️  ${rec}`));
}

console.log('\n📝 Debug Steps:');
console.log('  1. Run backend with: pnpm dev');
console.log('  2. Look for "[DURATION DEBUG]" logs');
console.log('  3. Check TTS provider and duration');
console.log('  4. Check story word count');

console.log('\n' + '='.repeat(60));
console.log('Diagnostic complete!');
console.log('='.repeat(60) + '\n');
