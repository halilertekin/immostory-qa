/**
 * Storyteller Service
 * Generates compelling property narration scripts using OpenRouter LLM API
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { ScrapedListing } from '../scraper/dto/scraped-listing.dto';

export interface StoryOptions {
  language: 'nl' | 'fr' | 'en';
  duration: number; // Target duration in seconds
  style: 'professional' | 'casual' | 'luxury' | 'energetic';
}

export interface GeneratedStory {
  script: string;
  estimatedDuration: number;
  wordCount: number;
  language: string;
  usage: {
    provider: string;
    model: string;
    durationMs: number;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

@Injectable()
export class StorytellerService {
  private readonly logger = new Logger(StorytellerService.name);
  private readonly openai: OpenAI;
  private readonly requestTimeoutMs: number;

  // Fallback model chain - try each in order until one succeeds
  private readonly models: string[] = [
    'openai/gpt-4o-mini',
    'google/gemini-2.0-flash-001',
    'mistralai/mistral-7b-instruct',
    'anthropic/claude-3-haiku',
  ];

  private readonly minWordRatio = 0.5;
  private readonly minWordFloor = 40;

  // Words per minute for different languages (approximate)
  private readonly WPM: Record<string, number> = {
    en: 150,
    nl: 140,
    fr: 145,
  };

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('OPENROUTER_API_KEY');
    const requestTimeoutMs = Number(
      this.config.get<string>('OPENROUTER_TIMEOUT_MS') || 25000
    );
    this.requestTimeoutMs = Number.isFinite(requestTimeoutMs) ? requestTimeoutMs : 25000;

    this.openai = new OpenAI({
      apiKey: apiKey || 'sk-placeholder',
      baseURL: 'https://openrouter.ai/api/v1',
      timeout: this.requestTimeoutMs,
      maxRetries: 1,
      defaultHeaders: {
        'HTTP-Referer': this.config.get('APP_URL') || 'https://immostory.be',
        'X-Title': 'Immostory Real Estate',
      },
    });

    // Allow override via env, otherwise use fallback chain
    const envModel = this.config.get<string>('OPENROUTER_MODEL');
    if (envModel) {
      this.models.unshift(envModel); // Prepend custom model
    }

    const envModels = this.config.get<string>('OPENROUTER_MODELS');
    if (envModels) {
      const parsed = envModels
        .split(',')
        .map((model) => model.trim())
        .filter(Boolean);
      if (parsed.length > 0) {
        this.models.splice(0, this.models.length, ...parsed);
      }
    }
  }

  /**
   * Generate a narration script for a property listing
   */
  async generateStory(
    listing: ScrapedListing,
    options: StoryOptions
  ): Promise<GeneratedStory> {
    const targetWordCount = this.calculateTargetWordCount(
      options.duration,
      options.language
    );

    const prompt = this.buildPrompt(listing, options, targetWordCount);

    this.logger.log(
      `Generating story for ${listing.title} (${options.language}, ${options.duration}s)`
    );

    const minWords = Math.max(
      this.minWordFloor,
      Math.floor(targetWordCount * this.minWordRatio)
    );

    // Try each model in the fallback chain
    let lastError: Error | null = null;

    for (const model of this.models) {
      try {
        this.logger.log(`Trying model: ${model}`);
        const startedAt = Date.now();

        const response = await this.withTimeout(
          this.openai.chat.completions.create({
            model,
            messages: [
              {
                role: 'system',
                content: this.getSystemPrompt(options.language),
              },
              {
                role: 'user',
                content: prompt,
              },
            ],
            temperature: 0.7,
            max_tokens: 1000,
          }),
          this.requestTimeoutMs,
          model
        );

        const script = response.choices[0]?.message?.content?.trim() || '';
        const wordCount = this.countWords(script);
        const estimatedDuration = this.estimateDuration(wordCount, options.language);
        const usage = response.usage;
        const durationMs = Date.now() - startedAt;

        if (!script || wordCount < minWords) {
          this.logger.warn(
            `Model ${model} returned too-short script (${wordCount} words, min ${minWords}).`
          );
          throw new Error('Generated script too short');
        }

        this.logger.log(
          `Generated script with ${model}: ${wordCount} words, ~${estimatedDuration}s`
        );

        return {
          script,
          estimatedDuration,
          wordCount,
          language: options.language,
          usage: {
            provider: 'openrouter',
            model,
            durationMs,
            inputTokens: usage?.prompt_tokens,
            outputTokens: usage?.completion_tokens,
            totalTokens: usage?.total_tokens,
          },
        };
      } catch (error: any) {
        lastError = error;
        this.logger.warn(`Model ${model} failed: ${error.message}`);

        // Continue to next model in chain
        if (this.models.indexOf(model) < this.models.length - 1) {
          this.logger.log(`Trying next fallback model...`);
        }
      }
    }

    // All models failed
    this.logger.error('All models failed to generate story:', lastError);

    const fallbackScript = this.buildFallbackScript(listing, options);
    const fallbackWordCount = this.countWords(fallbackScript);
    const fallbackDuration = this.estimateDuration(fallbackWordCount, options.language);

    this.logger.warn(
      `Using fallback script (${fallbackWordCount} words, ~${fallbackDuration}s)`
    );

    return {
      script: fallbackScript,
      estimatedDuration: fallbackDuration,
      wordCount: fallbackWordCount,
      language: options.language,
      usage: {
        provider: 'local-fallback',
        model: 'fallback',
        durationMs: 0,
      },
    };
  }

  /**
   * Get system prompt for the storyteller
   */
  private getSystemPrompt(language: string): string {
    const languageNames: Record<string, string> = {
      en: 'English',
      nl: 'Dutch/Flemish',
      fr: 'French',
    };

    return `You are a professional real estate video narrator creating scripts for property showcase videos.
Your scripts should be:
- Written in ${languageNames[language] || 'English'}
- Natural and conversational, perfect for text-to-speech
- Engaging and highlighting key selling points
- Concise but informative
- Professional but warm

Format guidelines:
- Use simple sentences that flow well when spoken
- Avoid complex punctuation that might confuse TTS
- Include natural pauses (use periods and commas appropriately)
- Start with a welcoming hook
- End with a call-to-action

Do NOT include:
- Stage directions or speaker notes
- Timestamps or scene descriptions
- Multiple speakers or dialogue
- Markdown formatting
- Emojis or special characters`;
  }

  /**
   * Build the prompt for story generation
   */
  private buildPrompt(
    listing: ScrapedListing,
    options: StoryOptions,
    targetWordCount: number
  ): string {
    const priceFormatted = listing.price
      ? new Intl.NumberFormat('nl-BE', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 0,
      }).format(listing.price)
      : 'Price on request';

    const priceInfo =
      listing.priceType === 'rent'
        ? `${priceFormatted} per month`
        : priceFormatted;

    const featuresText =
      listing.features?.slice(0, 10).join(', ') || 'Modern amenities';

    const styleInstructions: Record<string, string> = {
      professional:
        'Use a professional, trustworthy tone suitable for a real estate agency.',
      casual:
        'Use a friendly, approachable tone like talking to a friend about a great find.',
      luxury:
        'Use an elegant, sophisticated tone emphasizing exclusivity and premium features.',
      energetic:
        'Use an upbeat, enthusiastic tone with energy and excitement.',
    };

    return `Create a ${options.duration}-second narration script (approximately ${targetWordCount} words) for this property:

**Property Details:**
- Title: ${listing.title}
- Location: ${listing.city || 'Belgium'}${listing.postalCode ? ` (${listing.postalCode})` : ''}
- Price: ${priceInfo}
- Type: ${listing.propertyType || 'Property'}
- Bedrooms: ${listing.bedrooms || 'N/A'}
- Bathrooms: ${listing.bathrooms || 'N/A'}
- Living Area: ${listing.area || listing.livingArea ? `${listing.area || listing.livingArea} m²` : 'N/A'}
- Land Area: ${listing.landArea ? `${listing.landArea} m²` : 'N/A'}
- Energy Rating: ${listing.energyRating || 'N/A'}
- Features: ${featuresText}

**Description excerpt:**
${(listing.description || '').slice(0, 500)}

**Style instruction:**
${styleInstructions[options.style] || styleInstructions.professional}

**Requirements:**
- Write ONLY the narration script, nothing else
- Target length: ${targetWordCount} words (±10%)
- Language: ${options.language.toUpperCase()}
- Include: Opening hook, property highlights, location benefits, call-to-action
- Make it flow naturally for voice narration`;
  }

  /**
   * Build fallback script when LLM generation fails
   * These scripts are designed to be ~100-120 words to support 45-second videos
   */
  private buildFallbackScript(listing: ScrapedListing, options: StoryOptions): string {
    const language = options.language;
    const priceText = listing.price
      ? new Intl.NumberFormat('nl-BE', {
        style: 'currency',
        currency: 'EUR',
        maximumFractionDigits: 0,
      }).format(listing.price)
      : language === 'fr'
        ? 'Prix sur demande'
        : language === 'nl'
          ? 'Prijs op aanvraag'
          : 'Price on request';

    const city = listing.city || listing.address || (language === 'fr' ? 'Belgique' : 'België');
    const bedrooms = listing.bedrooms ? `${listing.bedrooms}` : null;
    const bathrooms = listing.bathrooms ? `${listing.bathrooms}` : null;
    const area = listing.livingArea || listing.area ? `${listing.livingArea || listing.area}` : null;
    const landArea = listing.landArea ? `${listing.landArea}` : null;
    const propertyType = listing.propertyType || (language === 'fr' ? 'propriété' : language === 'nl' ? 'woning' : 'property');
    const energyRating = listing.energyRating;

    // Extract up to 5 features
    const features = listing.features?.slice(0, 5) || [];

    if (language === 'fr') {
      return this.buildFrenchFallback(listing.title, city, priceText, propertyType, bedrooms, bathrooms, area, landArea, energyRating, features);
    }

    if (language === 'en') {
      return this.buildEnglishFallback(listing.title, city, priceText, propertyType, bedrooms, bathrooms, area, landArea, energyRating, features);
    }

    return this.buildDutchFallback(listing.title, city, priceText, propertyType, bedrooms, bathrooms, area, landArea, energyRating, features);
  }

  private buildDutchFallback(
    title: string | undefined,
    city: string,
    price: string,
    propertyType: string,
    bedrooms: string | null,
    bathrooms: string | null,
    area: string | null,
    landArea: string | null,
    energyRating: string | undefined,
    features: string[]
  ): string {
    const parts: string[] = [];

    // Opening hook (~25 words)
    parts.push(`Welkom bij deze prachtige ${propertyType} in het hart van ${city}. Een unieke kans om uw droomwoning te ontdekken in een van de beste locaties van de regio.`);

    // Price and basic specs (~30 words)
    const specs: string[] = [];
    if (bedrooms) specs.push(`${bedrooms} ruime slaapkamers`);
    if (bathrooms) specs.push(`${bathrooms} moderne badkamers`);
    if (area) specs.push(`maar liefst ${area} vierkante meter woonoppervlakte`);
    if (landArea) specs.push(`een royaal perceel van ${landArea} vierkante meter`);

    parts.push(`De vraagprijs bedraagt ${price}. Deze bijzondere woning biedt ${specs.length > 0 ? specs.join(', ') : 'uitstekende ruimte, modern comfort en een doordachte indeling'}.`);

    // Energy and features (~30 words)
    if (energyRating) {
      parts.push(`Met een uitstekend energielabel ${energyRating} bent u verzekerd van lage energiekosten en duurzaam woongenot voor de komende jaren.`);
    } else {
      parts.push(`De woning is voorzien van moderne isolatie en efficiënte verwarmingssystemen voor optimaal wooncomfort.`);
    }
    
    if (features.length > 0) {
      parts.push(`Bijzondere kenmerken zijn onder andere ${features.slice(0, 4).join(', ')}. Perfecte details die deze woning uniek maken.`);
    } else {
      parts.push(`De afwerking is van hoogwaardige kwaliteit met veel aandacht voor detail en moderne materialen.`);
    }

    // Location benefits (~25 words)
    parts.push(`De locatie in ${city} biedt uitstekende bereikbaarheid, goede scholen, winkels en alle voorzieningen op loopafstand. Ideaal voor gezinnen en professionals.`);

    // Call to action (~20 words)
    parts.push(`Mis deze unieke kans niet en maak vandaag nog een afspraak. Neem contact met ons op voor een vrijblijvende bezichtiging.`);

    return parts.join(' ').trim();
  }

  private buildEnglishFallback(
    title: string | undefined,
    city: string,
    price: string,
    propertyType: string,
    bedrooms: string | null,
    bathrooms: string | null,
    area: string | null,
    landArea: string | null,
    energyRating: string | undefined,
    features: string[]
  ): string {
    const parts: string[] = [];

    // Opening hook (~25 words)
    parts.push(`Welcome to this stunning ${propertyType} in the heart of ${city}. A unique opportunity to discover your dream home in one of the region's most desirable locations.`);

    // Price and basic specs (~30 words)
    const specs: string[] = [];
    if (bedrooms) specs.push(`${bedrooms} spacious bedrooms`);
    if (bathrooms) specs.push(`${bathrooms} modern bathrooms`);
    if (area) specs.push(`an impressive ${area} square meters of living space`);
    if (landArea) specs.push(`a generous plot of ${landArea} square meters`);

    parts.push(`Priced at ${price}, this exceptional property offers ${specs.length > 0 ? specs.join(', ') : 'excellent space, modern comfort, and a thoughtful layout'}.`);

    // Energy and features (~30 words)
    if (energyRating) {
      parts.push(`With an excellent energy rating of ${energyRating}, you can enjoy low energy costs and sustainable living for years to come.`);
    } else {
      parts.push(`The property features modern insulation and efficient heating systems for optimal living comfort throughout the year.`);
    }
    
    if (features.length > 0) {
      parts.push(`Special features include ${features.slice(0, 4).join(', ')}. Perfect details that make this property truly unique.`);
    } else {
      parts.push(`The finishing is of high quality with great attention to detail and modern materials throughout.`);
    }

    // Location benefits (~25 words)
    parts.push(`The location in ${city} offers excellent accessibility, good schools, shops, and all amenities within walking distance. Perfect for families and professionals alike.`);

    // Call to action (~20 words)
    parts.push(`Don't miss this unique opportunity and make an appointment today. Contact us now for a no-obligation viewing.`);

    return parts.join(' ').trim();
  }

  private buildFrenchFallback(
    title: string | undefined,
    city: string,
    price: string,
    propertyType: string,
    bedrooms: string | null,
    bathrooms: string | null,
    area: string | null,
    landArea: string | null,
    energyRating: string | undefined,
    features: string[]
  ): string {
    const parts: string[] = [];

    // Opening hook (~25 words)
    parts.push(`Bienvenue dans cette magnifique ${propertyType} au cœur de ${city}. Une opportunité unique de découvrir la maison de vos rêves dans l'un des meilleurs emplacements de la région.`);

    // Price and basic specs (~30 words)
    const specs: string[] = [];
    if (bedrooms) specs.push(`${bedrooms} chambres spacieuses`);
    if (bathrooms) specs.push(`${bathrooms} salles de bain modernes`);
    if (area) specs.push(`pas moins de ${area} mètres carrés de surface habitable`);
    if (landArea) specs.push(`un terrain généreux de ${landArea} mètres carrés`);

    parts.push(`Proposée à ${price}, cette propriété exceptionnelle offre ${specs.length > 0 ? specs.join(', ') : 'un excellent espace, un confort moderne et un agencement bien pensé'}.`);

    // Energy and features (~30 words)
    if (energyRating) {
      parts.push(`Avec une excellente étiquette énergétique ${energyRating}, profitez de faibles coûts énergétiques et d'un habitat durable pour les années à venir.`);
    } else {
      parts.push(`La propriété dispose d'une isolation moderne et de systèmes de chauffage efficaces pour un confort de vie optimal tout au long de l'année.`);
    }
    
    if (features.length > 0) {
      parts.push(`Les caractéristiques particulières comprennent ${features.slice(0, 4).join(', ')}. Des détails parfaits qui rendent cette propriété vraiment unique.`);
    } else {
      parts.push(`Les finitions sont de haute qualité avec une grande attention aux détails et des matériaux modernes dans toute la propriété.`);
    }

    // Location benefits (~25 words)
    parts.push(`L'emplacement à ${city} offre une excellente accessibilité, de bonnes écoles, des commerces et toutes les commodités à proximité. Parfait pour les familles et les professionnels.`);

    // Call to action (~20 words)
    parts.push(`Ne manquez pas cette opportunité unique et prenez rendez-vous dès aujourd'hui. Contactez-nous maintenant pour une visite sans engagement.`);

    return parts.join(' ').trim();
  }

  /**
   * Calculate target word count for duration
   */
  private calculateTargetWordCount(duration: number, language: string): number {
    const wpm = this.WPM[language] || 150;
    return Math.round((duration / 60) * wpm);
  }

  /**
   * Estimate duration from word count
   */
  private estimateDuration(wordCount: number, language: string): number {
    const wpm = this.WPM[language] || 150;
    return Math.round((wordCount / wpm) * 60);
  }

  /**
   * Count words in text
   */
  private countWords(text: string): number {
    return text
      .trim()
      .split(/\s+/)
      .filter((word) => word.length > 0).length;
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    model: string
  ): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`Model ${model} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }
}
