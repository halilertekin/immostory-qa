/**
 * Text-to-Speech Service
 * Generates voice narration using ElevenLabs API
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EXTENDED_VOICES, getVoicesForLanguage, getDefaultVoice, getVoiceById, type VoiceConfig } from './voices.config';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import * as googleTTS from 'google-tts-api';
import { GoogleAuth } from 'google-auth-library';

// Set FFmpeg path before importing fluent-ffmpeg
const FFMPEG_PATH = '/opt/homebrew/bin/ffmpeg';
if (fs.existsSync(FFMPEG_PATH)) {
  process.env.FFMPEG_PATH = FFMPEG_PATH;
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
const ffmpeg = require('fluent-ffmpeg');

// Set FFmpeg path explicitly
if (fs.existsSync(FFMPEG_PATH)) {
  ffmpeg.setFfmpegPath(FFMPEG_PATH);
}

// Disable capabilities check
(ffmpeg as any).__capabilitiesChecked = true;

const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);

export interface TTSOptions {
  language: 'nl' | 'fr' | 'en';
  stability?: number; // 0-1, default 0.5
  similarityBoost?: number; // 0-1, default 0.75
  voiceId?: string;
}

export interface TTSResult {
  audioPath: string;
  duration: number; // Estimated duration in seconds
  format: 'mp3';
  provider: string;
  charCount: number;
  durationMs: number;
}

type TTSRawResult = {
  audioPath: string;
  duration: number;
  format: 'mp3';
};

@Injectable()
export class TTSService {
  private readonly logger = new Logger(TTSService.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.elevenlabs.io/v1';

  // Voice IDs for different languages
  private readonly voices: Record<string, string>;

  // Temp directory for audio files
  private readonly tempDir: string;

  // Google Cloud TTS
  private readonly googleAuth?: GoogleAuth;
  private readonly googleTtsEnabled: boolean;
  private readonly googleTtsVoices: Record<string, string>;
  private readonly googleTtsSpeakingRate: number;
  private readonly googleTtsPitch: number;
  private readonly preferGoogleTts: boolean;
  private readonly elevenlabsVoicesTtlMs: number;
  private voicesCacheAll:
    | {
      data: Array<{ voiceId: string; name: string; language?: string; category?: string; previewUrl?: string }>;
      fetchedAt: number;
    }
    | null = null;
  private voicesCacheUsable:
    | {
      data: Array<{ voiceId: string; name: string; language?: string; category?: string; previewUrl?: string }>;
      fetchedAt: number;
    }
    | null = null;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('ai.elevenlabsApiKey') || this.config.get<string>('ELEVENLABS_API_KEY') || '';

    // Configure voice IDs (these can be customized in .env)
    this.voices = {
      nl: this.config.get('ELEVENLABS_VOICE_ID_NL') || 'pNInz6obpgDQGcFmaJgB', // Adam (multilingual)
      fr: this.config.get('ELEVENLABS_VOICE_ID_FR') || 'EXAVITQu4vr4xnSDxMaL', // Bella
      en: this.config.get('ELEVENLABS_VOICE_ID_EN') || '21m00Tcm4TlvDq8ikWAM', // Rachel
    };

    // Set temp directory
    this.tempDir =
      this.config.get('TEMP_DIR') || path.join(process.cwd(), 'tmp', 'audio');

    const credentialsJson = this.config.get<string>('GOOGLE_TTS_CREDENTIALS_JSON');
    const credentialsPath = this.config.get<string>('GOOGLE_APPLICATION_CREDENTIALS');
    const projectId = this.config.get<string>('GOOGLE_TTS_PROJECT_ID');

    const hasCredentials = !!credentialsJson || !!credentialsPath;
    if (hasCredentials) {
      const scopes = ['https://www.googleapis.com/auth/cloud-platform'];
      if (credentialsJson) {
        try {
          const parsed = JSON.parse(credentialsJson);
          this.googleAuth = new GoogleAuth({ credentials: parsed, scopes, projectId });
        } catch (error) {
          this.logger.warn('Failed to parse GOOGLE_TTS_CREDENTIALS_JSON');
        }
      } else {
        this.googleAuth = new GoogleAuth({ scopes, projectId });
      }
    }

    this.googleTtsEnabled = !!this.googleAuth;
    const preferredProvider = (this.config.get<string>('TTS_PROVIDER') || '').toLowerCase();
    this.preferGoogleTts =
      preferredProvider === 'google' ||
      preferredProvider === 'vertex' ||
      preferredProvider === 'gcp' ||
      (!preferredProvider && this.googleTtsEnabled);

    this.googleTtsVoices = {
      nl: this.config.get('GOOGLE_TTS_VOICE_NL') || 'nl-NL-Standard-B',
      fr: this.config.get('GOOGLE_TTS_VOICE_FR') || 'fr-FR-Standard-A',
      en: this.config.get('GOOGLE_TTS_VOICE_EN') || 'en-US-Standard-C',
    };

    this.googleTtsSpeakingRate = Number(this.config.get('GOOGLE_TTS_SPEAKING_RATE') || 1);
    this.googleTtsPitch = Number(this.config.get('GOOGLE_TTS_PITCH') || 0);

    this.elevenlabsVoicesTtlMs = Number(
      this.config.get('ELEVENLABS_VOICES_TTL_MS') || 10 * 60 * 1000
    );
  }

  /**
   * Generate speech from text
   */
  async generateSpeech(text: string, options: TTSOptions): Promise<TTSResult> {
    const voiceId =
      options.voiceId || this.voices[options.language] || this.voices.en;

    this.logger.log(
      `Generating TTS: ${text.length} chars, language: ${options.language}, voiceId: ${voiceId}`
    );

    // Ensure temp directory exists
    await this.ensureTempDir();

    if (!text.trim()) {
      const filename = `tts_silent_${Date.now()}_${options.language}.mp3`;
      const audioPath = path.join(this.tempDir, filename);
      await this.generateSilentAudio(audioPath, 3);
      return {
        audioPath,
        duration: 3,
        format: 'mp3',
        provider: 'silent',
        charCount: text.length,
        durationMs: 0,
      };
    }

    const attempts: Array<{ provider: string; error: string }> = [];
    let triedGoogle = false;

    if (this.preferGoogleTts && this.googleTtsEnabled) {
      try {
        triedGoogle = true;
        const startedAt = Date.now();
        const result = await this.generateGoogleCloudTTS(text, options);
        return {
          ...result,
          provider: 'google-cloud-tts',
          charCount: text.length,
          durationMs: Date.now() - startedAt,
        };
      } catch (error: any) {
        attempts.push({ provider: 'google-cloud-tts', error: error.message });
        this.logger.warn(`Google TTS failed: ${error.message}`);
      }
    }

    if (this.apiKey) {
      try {
        const startedAt = Date.now();
        const result = await this.generateElevenLabsTTS(text, options);
        return {
          ...result,
          provider: 'elevenlabs',
          charCount: text.length,
          durationMs: Date.now() - startedAt,
        };
      } catch (error: any) {
        attempts.push({ provider: 'elevenlabs', error: error.message });
        this.logger.warn(`ElevenLabs failed: ${error.message}`);
      }
    } else {
      this.logger.warn('ElevenLabs API key missing; skipping ElevenLabs');
    }

    if (!triedGoogle && this.googleTtsEnabled) {
      try {
        const startedAt = Date.now();
        const result = await this.generateGoogleCloudTTS(text, options);
        return {
          ...result,
          provider: 'google-cloud-tts',
          charCount: text.length,
          durationMs: Date.now() - startedAt,
        };
      } catch (error: any) {
        attempts.push({ provider: 'google-cloud-tts', error: error.message });
        this.logger.warn(`Google TTS fallback failed: ${error.message}`);
      }
    }

    try {
      const startedAt = Date.now();
      const result = await this.generateGoogleTTS(text, options.language);
      return {
        ...result,
        provider: 'google-tts-api',
        charCount: text.length,
        durationMs: Date.now() - startedAt,
      };
    } catch (error: any) {
      attempts.push({ provider: 'google-tts-api', error: error.message });
      this.logger.warn(`Google TTS API fallback failed: ${error.message}`);
    }

    // Final fallback: silent audio
    const filename = `tts_silent_${Date.now()}.mp3`;
    const audioPath = path.join(this.tempDir, filename);
    await this.generateSilentAudio(audioPath, 5);

    this.logger.warn(`All TTS providers failed: ${JSON.stringify(attempts)}`);

    return {
      audioPath,
      duration: 5,
      format: 'mp3',
      provider: 'silent',
      charCount: text.length,
      durationMs: 0,
    };
  }

  private getAudioDurationSeconds(audioPath: string): Promise<number | null> {
    return new Promise((resolve) => {
      ffmpeg.ffprobe(audioPath, (err: any, data: any) => {
        if (err) {
          resolve(null);
          return;
        }
        const d = data?.format?.duration;
        const duration = typeof d === 'number' && isFinite(d) && d > 0 ? d : null;
        resolve(duration ? Math.ceil(duration) : null);
      });
    });
  }

  private async generateElevenLabsTTS(text: string, options: TTSOptions): Promise<TTSRawResult> {
    const voiceId =
      options.voiceId || this.voices[options.language] || this.voices.en;

    const requestVoice = async (voice: string) => {
      return axios.post(
        `${this.baseUrl}/text-to-speech/${voice}`,
        {
          text,
          model_id: 'eleven_multilingual_v2',
          voice_settings: {
            stability: options.stability ?? 0.5,
            similarity_boost: options.similarityBoost ?? 0.75,
            style: 0.5,
            use_speaker_boost: true,
          },
        },
        {
          headers: {
            Accept: 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': this.apiKey,
          },
          responseType: 'arraybuffer',
          timeout: 60000,
        }
      );
    };

    try {
      const response = await requestVoice(voiceId);
      const filename = `tts_${Date.now()}_${options.language}.mp3`;
      const audioPath = path.join(this.tempDir, filename);
      await writeFile(audioPath, response.data);

      const wordCount = text.split(/\s+/).filter(Boolean).length;
      const estimatedDuration = Math.ceil((wordCount / 150) * 60);
      const probedDuration = await this.getAudioDurationSeconds(audioPath);
      const duration = probedDuration ?? estimatedDuration;

      this.logger.log(`ElevenLabs TTS generated: ${audioPath} (~${duration}s)`);

      return { audioPath, duration, format: 'mp3' };
    } catch (error: any) {
      if (error.response?.status === 404 || error.response?.status === 422) {
        if (voiceId !== this.voices.en) {
          this.logger.warn('ElevenLabs voice/model request failed; retrying with fallback voice.');
          const response = await requestVoice(this.voices.en);
          const filename = `tts_${Date.now()}_${options.language}.mp3`;
          const audioPath = path.join(this.tempDir, filename);
          await writeFile(audioPath, response.data);

          const wordCount = text.split(/\s+/).filter(Boolean).length;
          const estimatedDuration = Math.ceil((wordCount / 150) * 60);
          const probedDuration = await this.getAudioDurationSeconds(audioPath);
          const duration = probedDuration ?? estimatedDuration;

          this.logger.log(`ElevenLabs fallback TTS generated: ${audioPath} (~${duration}s)`);
          return { audioPath, duration, format: 'mp3' };
        }
      }

      const message = error.response
        ? `ElevenLabs API Error (${error.response.status})`
        : `ElevenLabs network error: ${error.message}`;
      throw new Error(message);
    }
  }

  private getGoogleLanguageCode(language: string, voiceName: string): string {
    if (voiceName.includes('-')) {
      const parts = voiceName.split('-');
      if (parts.length >= 2) {
        return `${parts[0]}-${parts[1]}`;
      }
    }
    const fallback: Record<string, string> = {
      en: 'en-US',
      nl: 'nl-NL',
      fr: 'fr-FR',
    };
    return fallback[language] || 'en-US';
  }

  private async generateGoogleCloudTTS(text: string, options: TTSOptions): Promise<TTSRawResult> {
    if (!this.googleAuth) {
      throw new Error('Google TTS not configured');
    }

    const voiceName =
      options.voiceId || this.googleTtsVoices[options.language] || this.googleTtsVoices.en;
    const languageCode = this.getGoogleLanguageCode(options.language, voiceName);

    const client = await this.googleAuth.getClient();
    const token = await client.getAccessToken();
    const accessToken = typeof token === 'string' ? token : token?.token;

    if (!accessToken) {
      throw new Error('Failed to obtain Google access token');
    }

    const response = await axios.post(
      'https://texttospeech.googleapis.com/v1/text:synthesize',
      {
        input: { text },
        voice: { languageCode, name: voiceName },
        audioConfig: {
          audioEncoding: 'MP3',
          speakingRate: this.googleTtsSpeakingRate,
          pitch: this.googleTtsPitch,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      }
    );

    const audioContent = response.data?.audioContent;
    if (!audioContent) {
      throw new Error('Google TTS response missing audioContent');
    }

    const filename = `tts_google_${Date.now()}_${options.language}.mp3`;
    const audioPath = path.join(this.tempDir, filename);
    await writeFile(audioPath, Buffer.from(audioContent, 'base64'));

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const estimatedDuration = Math.ceil((wordCount / 150) * 60);
    const probedDuration = await this.getAudioDurationSeconds(audioPath);
    const duration = probedDuration ?? estimatedDuration;

    this.logger.log(`Google Cloud TTS generated: ${audioPath} (~${duration}s)`);

    return {
      audioPath,
      duration,
      format: 'mp3',
    };
  }

  /**
   * Get available voices
   */
  async getVoices(options?: {
    onlyUsable?: boolean;
  }): Promise<Array<{ voiceId: string; name: string; language?: string; category?: string; previewUrl?: string }>> {
    const cache = options?.onlyUsable ? this.voicesCacheUsable : this.voicesCacheAll;
    if (cache && Date.now() - cache.fetchedAt < this.elevenlabsVoicesTtlMs) {
      return cache.data;
    }

    if (!this.apiKey) {
      throw new Error('ElevenLabs API key missing');
    }

    try {
      const response = await axios.get(`${this.baseUrl}/voices`, {
        headers: {
          'xi-api-key': this.apiKey,
        },
      });

      const rawVoices = Array.isArray(response.data?.voices) ? response.data.voices : [];
      const filtered = options?.onlyUsable
        ? rawVoices.filter(
          (voice: any) =>
            Boolean(voice?.voice_id) &&
            Boolean(voice?.name) &&
            Boolean(voice?.preview_url) &&
            voice?.permission_on_resource !== false
        )
        : rawVoices;
      const data = filtered.map((voice: any) => ({
        voiceId: voice.voice_id,
        name: voice.name,
        language: voice.labels?.language,
        category: voice.category,
        previewUrl: voice.preview_url,
      }));
      const entry = { data, fetchedAt: Date.now() };
      if (options?.onlyUsable) {
        this.voicesCacheUsable = entry;
      } else {
        this.voicesCacheAll = entry;
      }
      return data;
    } catch (error) {
      this.logger.error('Failed to get voices:', error);
      throw error;
    }
  }

  /**
   * Check API quota/usage
   */
  async getUsage(): Promise<{
    characterCount: number;
    characterLimit: number;
    remainingCharacters: number;
  }> {
    try {
      const response = await axios.get(`${this.baseUrl}/user/subscription`, {
        headers: {
          'xi-api-key': this.apiKey,
        },
      });

      const data = response.data;
      return {
        characterCount: data.character_count || 0,
        characterLimit: data.character_limit || 0,
        remainingCharacters:
          (data.character_limit || 0) - (data.character_count || 0),
      };
    } catch (error) {
      this.logger.error('Failed to get usage:', error);
      throw error;
    }
  }

  /**
   * Ensure temp directory exists
   */
  private async ensureTempDir(): Promise<void> {
    try {
      await mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      // Ignore if already exists
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * Clean up old temp files
   */
  async cleanupTempFiles(maxAgeHours = 24): Promise<number> {
    let cleaned = 0;

    try {
      const files = fs.readdirSync(this.tempDir);
      const now = Date.now();
      const maxAge = maxAgeHours * 60 * 60 * 1000;

      for (const file of files) {
        if (!file.startsWith('tts_')) continue;

        const filePath = path.join(this.tempDir, file);
        const stats = fs.statSync(filePath);

        if (now - stats.mtimeMs > maxAge) {
          fs.unlinkSync(filePath);
          cleaned++;
        }
      }

      if (cleaned > 0) {
        this.logger.log(`Cleaned up ${cleaned} old TTS files`);
      }
    } catch (error) {
      this.logger.error('Cleanup failed:', error);
    }

    return cleaned;
  }

  /**
   * Generate silent audio file
   * Uses lavfi if available, otherwise creates a minimal valid MP3
   */
  private async generateSilentAudio(audioPath: string, durationSeconds: number): Promise<void> {
    // Try lavfi first
    try {
      await new Promise<void>((resolve, reject) => {
        ffmpeg()
          .input('anullsrc=r=44100:cl=stereo')
          .inputFormat('lavfi')
          .duration(durationSeconds)
          .audioCodec('libmp3lame')
          .audioBitrate('128k')
          .save(audioPath)
          .on('end', () => resolve())
          .on('error', (err: any) => reject(err));
      });
      return;
    } catch (lavfiError) {
      this.logger.warn(`Lavfi silent audio failed: ${lavfiError.message}, using CLI fallback`);
    }

    // Fallback: use ffmpeg CLI directly
    try {
      const { execSync } = require('child_process');
      execSync(
        `ffmpeg -y -f lavfi -i "anullsrc=r=44100:cl=stereo" -t ${durationSeconds} -c:a libmp3lame -b:a 128k "${audioPath}"`,
        { stdio: 'pipe' }
      );
      return;
    } catch (cliError) {
      this.logger.warn('CLI ffmpeg fallback also failed, creating minimal silent MP3');
    }

    // Last resort: create a minimal valid MP3 file (essentially a silent frame)
    // This is a pre-generated ~1 second silent MP3 encoded as base64
    const silentMp3Base64 = 'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRwmHAAAAAAD/+9DEAAAGAAGn9AAAIgAANP8AAABMQUAABAwAwDg+D4Ph+sDBh//4Pg+D9YGP/wfB8Hwf/l3/5d/+D4f/y7///8u//y7/8u//Lv/y7/rAwMDAwEBONQ0AAAAwMDAwMBAQEA//vQxBiAAADSAAAAAAAAANIAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+9DEUgPAAADSAAAAAAAAA0gAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
    const buffer = Buffer.from(silentMp3Base64, 'base64');
    fs.writeFileSync(audioPath, buffer);
  }


  /**
   * Fallback to Google TTS (Free)
   * Handles long text by splitting into chunks and concatenating audio
   */
  private async generateGoogleTTS(text: string, language: string): Promise<TTSRawResult> {
    try {
      this.logger.log(`Generating Google TTS fallback for language: ${language}, textLength: ${text.length} chars`);

      // Map language codes (nl -> nl, fr -> fr, en -> en)
      const lang = language === 'en' ? 'en-US' : language;

      // Google TTS has ~200 char limit per request
      // Split text into chunks at sentence boundaries where possible
      const chunks = this.splitTextForGoogleTTS(text, 190); // Use 190 to be safe
      this.logger.log(`[TTS DEBUG] Google TTS: Split text into ${chunks.length} chunks`);

      if (chunks.length === 0) {
        throw new Error('No text to generate');
      }

      const timestamp = Date.now();
      const audioChunks: string[] = [];

      // Generate audio for each chunk
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        this.logger.debug(`[TTS DEBUG] Processing chunk ${i + 1}/${chunks.length}: ${chunk.length} chars`);

        const url = googleTTS.getAudioUrl(chunk, {
          lang,
          slow: false,
          host: 'https://translate.google.com',
        });

        const response = await axios.get(url, { responseType: 'arraybuffer' });
        const chunkPath = path.join(this.tempDir, `tts_google_chunk_${timestamp}_${i}.mp3`);
        await writeFile(chunkPath, response.data);
        audioChunks.push(chunkPath);
      }

      const finalPath = path.join(this.tempDir, `tts_google_${timestamp}_${language}.mp3`);

      // If only one chunk, just rename it
      if (audioChunks.length === 1) {
        await fs.promises.rename(audioChunks[0], finalPath);
      } else {
        // Concatenate all audio chunks using FFmpeg
        await this.concatenateAudioFiles(audioChunks, finalPath);
        // Clean up chunk files
        for (const chunkPath of audioChunks) {
          try {
            await fs.promises.unlink(chunkPath);
          } catch (e) {
            // Ignore cleanup errors
          }
        }
      }

      // Get actual duration using FFprobe
      const probedDuration = await this.getAudioDurationSeconds(finalPath);
      
      // Estimate duration from word count as fallback
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      const estimatedDuration = Math.max(1, Math.ceil((wordCount / 150) * 60));
      const duration = probedDuration ?? estimatedDuration;

      this.logger.log(`Google TTS generated: ${finalPath} (~${duration}s from ${chunks.length} chunks)`);

      return {
        audioPath: finalPath,
        duration,
        format: 'mp3',
      };
    } catch (err: any) {
      this.logger.error('Google TTS fallback failed:', err);
      throw new Error('All TTS providers failed');
    }
  }

  /**
   * Split text into chunks for Google TTS (max ~200 chars per chunk)
   * Tries to split at sentence boundaries for natural speech
   */
  private splitTextForGoogleTTS(text: string, maxChars: number): string[] {
    if (!text || text.length === 0) return [];
    if (text.length <= maxChars) return [text.trim()];

    const chunks: string[] = [];
    let remaining = text.trim();

    while (remaining.length > 0) {
      if (remaining.length <= maxChars) {
        chunks.push(remaining);
        break;
      }

      // Find the best split point (sentence end, then comma, then space)
      let splitAt = -1;
      const searchRange = remaining.slice(0, maxChars);

      // Prefer sentence endings
      const sentenceEnd = Math.max(
        searchRange.lastIndexOf('. '),
        searchRange.lastIndexOf('! '),
        searchRange.lastIndexOf('? ')
      );
      if (sentenceEnd > maxChars * 0.3) {
        splitAt = sentenceEnd + 2;
      }

      // Fall back to comma
      if (splitAt === -1) {
        const commaPos = searchRange.lastIndexOf(', ');
        if (commaPos > maxChars * 0.3) {
          splitAt = commaPos + 2;
        }
      }

      // Fall back to last space
      if (splitAt === -1) {
        const spacePos = searchRange.lastIndexOf(' ');
        if (spacePos > 0) {
          splitAt = spacePos + 1;
        }
      }

      // Last resort: hard cut
      if (splitAt === -1) {
        splitAt = maxChars;
      }

      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }

    return chunks.filter(c => c.length > 0);
  }

  /**
   * Concatenate multiple audio files using FFmpeg
   */
  private async concatenateAudioFiles(inputFiles: string[], outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // Create a concat list file
      const listPath = outputPath + '.list';
      const listContent = inputFiles.map(f => `file '${f}'`).join('\n');
      fs.writeFileSync(listPath, listContent);

      ffmpeg()
        .input(listPath)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .audioCodec('libmp3lame')
        .audioBitrate('128k')
        .on('end', () => {
          // Clean up list file
          try { fs.unlinkSync(listPath); } catch (e) { /* ignore */ }
          resolve();
        })
        .on('error', (err: any) => {
          try { fs.unlinkSync(listPath); } catch (e) { /* ignore */ }
          reject(err);
        })
        .save(outputPath);
    });
  }

  /**
   * Get available voices for a language (extended voice support)
   */
  getAvailableVoices(language: 'nl' | 'fr' | 'en'): VoiceConfig[] {
    return getVoicesForLanguage(language);
  }

  /**
   * Get voices filtered by gender
   */
  getVoicesByGender(language: 'nl' | 'fr' | 'en', gender: 'male' | 'female'): VoiceConfig[] {
    const voices = getVoicesForLanguage(language);
    return voices.filter(v => v.gender === gender);
  }

  /**
   * Get default voice for language (with fallback)
   */
  getDefaultVoiceForLanguage(language: 'nl' | 'fr' | 'en'): VoiceConfig {
    return getDefaultVoice(language);
  }

  /**
   * Get voice by ID
   */
  getVoiceConfig(voiceId: string): VoiceConfig | undefined {
    return getVoiceById(voiceId);
  }
}
