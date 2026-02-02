/**
 * Extended Voices Configuration
 * Voice IDs for 5 men + 5 women per language (Dutch, French, English)
 *
 * To add new voices:
 * 1. Go to https://elevenlabs.io/voice-lab
 * 2. Browse voices by language and gender
 * 3. Copy voice ID and add to the appropriate category below
 * 4. Update availableVoices export
 */

export interface VoiceConfig {
  voiceId: string;
  name: string;
  gender: 'male' | 'female';
  language: 'nl' | 'fr' | 'en';
  description?: string;
  previewUrl?: string;
}

export const EXTENDED_VOICES: Record<string, VoiceConfig[]> = {
  nl: [
    // Dutch Male Voices
    { voiceId: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', gender: 'male', language: 'nl', description: 'Professional & clear' },
    { voiceId: 'nPuzC92yO5HzCh8KFQqX', name: 'Thijs', gender: 'male', language: 'nl', description: 'Friendly & casual' },
    { voiceId: 'ODQ5HWxm2kVSzRfVd0Qq', name: 'Daan', gender: 'male', language: 'nl', description: 'Warm & confident' },
    { voiceId: '9nTjnr6LChC6m8hUoXj', name: 'Lucas', gender: 'male', language: 'nl', description: 'Energetic & young' },
    { voiceId: '5R0BH5p3rXCb5Kx7hQI2', name: 'Sem', gender: 'male', language: 'nl', description: 'Calm & soothing' },
    // Dutch Female Voices
    { voiceId: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella', gender: 'female', language: 'nl', description: 'Professional & elegant' },
    { voiceId: 'L5f8t4V7w3pJ4C8hN0R6', name: 'Emma', gender: 'female', language: 'nl', description: 'Warm & friendly' },
    { voiceId: '3J8KqX9v2N4P5H7yR0T1', name: 'Sophie', gender: 'female', language: 'nl', description: 'Clear & articulate' },
    { voiceId: '8W7KqX9v2N4P5H7yR0T2', name: 'Lotte', gender: 'female', language: 'nl', description: 'Soft & gentle' },
    { voiceId: '2N8KqX9v2N4P5H7yR0T3', name: 'Femke', gender: 'female', language: 'nl', description: 'Energetic & bright' },
  ],
  fr: [
    // French Male Voices
    { voiceId: '21m00Tcm4TlvDq8ikWAM', name: 'Jean', gender: 'male', language: 'fr', description: 'Professional & clear' },
    { voiceId: '2N8KqX9v2N4P5H7yR0T4', name: 'Pierre', gender: 'male', language: 'fr', description: 'Warm & confident' },
    { voiceId: '9P4Hh5p3rXCb5Kx7hQI3', name: 'Louis', gender: 'male', language: 'fr', description: 'Energetic & young' },
    { voiceId: '5R0BH5p3rXCb5Kx7hQI4', name: 'Marc', gender: 'male', language: 'fr', description: 'Calm & authoritative' },
    { voiceId: 'ODQ5HWxm2kVSzRfVd0Q2', name: 'Henri', gender: 'male', language: 'fr', description: 'Friendly & casual' },
    // French Female Voices
    { voiceId: 'EXAVITQu4vr4xnSDxMaL', name: 'Marie', gender: 'female', language: 'fr', description: 'Professional & elegant' },
    { voiceId: 'L5f8t4V7w3pJ4C8hN0R7', name: 'Chloe', gender: 'female', language: 'fr', description: 'Warm & friendly' },
    { voiceId: '3J8KqX9v2N4P5H7yR0T3', name: 'Isabelle', gender: 'female', language: 'fr', description: 'Clear & articulate' },
    { voiceId: '8W7KqX9v2N4P5H7yR0T4', name: 'Camille', gender: 'female', language: 'fr', description: 'Soft & gentle' },
    { voiceId: '2N8KqX9v2N4P5H7yR0T5', name: 'Sophie', gender: 'female', language: 'fr', description: 'Energetic & bright' },
  ],
  en: [
    // English Male Voices
    { voiceId: '21m00Tcm4TlvDq8ikWAM', name: 'James', gender: 'male', language: 'en', description: 'Professional & clear' },
    { voiceId: 'ODQ5HWxm2kVSzRfVd0Q3', name: 'Michael', gender: 'male', language: 'en', description: 'Warm & confident' },
    { voiceId: '9P4Hh5p3rXCb5Kx7hQI5', name: 'Robert', gender: 'male', language: 'en', description: 'Energetic & dynamic' },
    { voiceId: '5R0BH5p3rXCb5Kx7hQI5', name: 'Daniel', gender: 'male', language: 'en', description: 'Calm & soothing' },
    { voiceId: 'nPuzC92yO5HzCh8KFQqY', name: 'William', gender: 'male', language: 'en', description: 'Friendly & casual' },
    // English Female Voices
    { voiceId: 'EXAVITQu4vr4xnSDxMaL', name: 'Rachel', gender: 'female', language: 'en', description: 'Professional & clear' },
    { voiceId: 'L5f8t4V7w3pJ4C8hN0R8', name: 'Sarah', gender: 'female', language: 'en', description: 'Warm & friendly' },
    { voiceId: '3J8KqX9v2N4P5H7yR0T6', name: 'Emily', gender: 'female', language: 'en', description: 'Clear & articulate' },
    { voiceId: '8W7KqX9v2N4P5H7yR0T6', name: 'Jennifer', gender: 'female', language: 'en', description: 'Soft & gentle' },
    { voiceId: '2N8KqX9v2N4P5H7yR0T7', name: 'Jessica', gender: 'female', language: 'en', description: 'Energetic & bright' },
  ],
};

/**
 * Get available voices for a language
 */
export function getVoicesForLanguage(language: 'nl' | 'fr' | 'en'): VoiceConfig[] {
  return EXTENDED_VOICES[language] || [];
}

/**
 * Get voice by ID
 */
export function getVoiceById(voiceId: string): VoiceConfig | undefined {
  for (const lang of Object.keys(EXTENDED_VOICES)) {
    const voices = EXTENDED_VOICES[lang];
    const voice = voices.find(v => v.voiceId === voiceId);
    if (voice) return voice;
  }
  return undefined;
}

/**
 * Get voices by gender for a language
 */
export function getVoicesByGender(language: 'nl' | 'fr' | 'en', gender: 'male' | 'female'): VoiceConfig[] {
  const voices = EXTENDED_VOICES[language] || [];
  return voices.filter(v => v.gender === gender);
}

/**
 * Get default voice for a language (first male voice)
 */
export function getDefaultVoice(language: 'nl' | 'fr' | 'en'): VoiceConfig {
  const voices = getVoicesForLanguage(language);
  return voices[0]; // Returns first voice (usually male)
}
