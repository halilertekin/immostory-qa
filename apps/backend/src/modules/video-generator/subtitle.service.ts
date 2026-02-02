/**
 * Subtitle Service
 * Generates SRT subtitles from text with timing
 */

import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';

const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);

export interface SubtitleEntry {
  index: number;
  startTime: number; // in seconds
  endTime: number; // in seconds
  text: string;
}

export interface SubtitleOptions {
  maxCharsPerLine?: number; // Default 40
  maxLinesPerSubtitle?: number; // Default 2
  wordsPerMinute?: number; // Default 150
  minDisplayTime?: number; // Minimum display time per subtitle in seconds
}

export interface SubtitleResult {
  srtPath: string;
  entries: SubtitleEntry[];
  totalDuration: number;
}

@Injectable()
export class SubtitleService {
  private readonly logger = new Logger(SubtitleService.name);
  private readonly tempDir: string;

  constructor() {
    this.tempDir = path.join(process.cwd(), 'tmp', 'subtitles');
  }

  /**
   * Generate subtitles from script text
   */
  async generateSubtitles(
    script: string,
    audioDuration: number,
    options: SubtitleOptions = {}
  ): Promise<SubtitleResult> {
    const {
      maxCharsPerLine = 40,
      maxLinesPerSubtitle = 2,
      minDisplayTime = 1.5,
    } = options;

    this.logger.log(`Generating subtitles for ${script.length} chars`);

    // Split script into sentences
    const sentences = this.splitIntoSentences(script);

    // Create subtitle entries with timing
    const entries = this.createSubtitleEntries(
      sentences,
      audioDuration,
      maxCharsPerLine,
      maxLinesPerSubtitle,
      minDisplayTime
    );

    // Ensure temp directory exists
    await this.ensureTempDir();

    // Generate SRT file
    const filename = `subtitle_${Date.now()}.srt`;
    const srtPath = path.join(this.tempDir, filename);
    const srtContent = this.generateSRT(entries);

    await writeFile(srtPath, srtContent, 'utf-8');

    this.logger.log(
      `Generated ${entries.length} subtitle entries: ${srtPath}`
    );

    return {
      srtPath,
      entries,
      totalDuration: audioDuration,
    };
  }

  /**
   * Split text into sentences
   */
  private splitIntoSentences(text: string): string[] {
    // Split on sentence-ending punctuation, keeping the punctuation
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    return sentences;
  }

  /**
   * Create subtitle entries with timing
   */
  private createSubtitleEntries(
    sentences: string[],
    totalDuration: number,
    maxCharsPerLine: number,
    maxLinesPerSubtitle: number,
    minDisplayTime: number
  ): SubtitleEntry[] {
    const entries: SubtitleEntry[] = [];

    // Calculate words and time per word
    const allWords = sentences.join(' ').split(/\s+/);
    const totalWords = allWords.length;
    const timePerWord = totalDuration / totalWords;

    let currentWordIndex = 0;
    let currentTime = 0;

    for (const sentence of sentences) {
      // Split long sentences into chunks
      const chunks = this.splitIntoChunks(
        sentence,
        maxCharsPerLine,
        maxLinesPerSubtitle
      );

      for (const chunk of chunks) {
        const wordCount = chunk.split(/\s+/).length;
        const duration = Math.max(wordCount * timePerWord, minDisplayTime);

        const startTime = currentTime;
        const endTime = Math.min(startTime + duration, totalDuration);

        entries.push({
          index: entries.length + 1,
          startTime,
          endTime,
          text: chunk,
        });

        currentTime = endTime;
        currentWordIndex += wordCount;
      }
    }

    // Adjust last entry to match total duration
    if (entries.length > 0) {
      entries[entries.length - 1].endTime = totalDuration;
    }

    return entries;
  }

  /**
   * Split text into display-friendly chunks
   */
  private splitIntoChunks(
    text: string,
    maxCharsPerLine: number,
    maxLines: number
  ): string[] {
    const maxChars = maxCharsPerLine * maxLines;
    const chunks: string[] = [];

    if (text.length <= maxChars) {
      // Wrap into lines if needed
      chunks.push(this.wrapText(text, maxCharsPerLine, maxLines));
      return chunks;
    }

    // Split into multiple subtitle chunks
    const words = text.split(/\s+/);
    let currentChunk: string[] = [];
    let currentLength = 0;

    for (const word of words) {
      if (currentLength + word.length + 1 > maxChars) {
        if (currentChunk.length > 0) {
          chunks.push(
            this.wrapText(currentChunk.join(' '), maxCharsPerLine, maxLines)
          );
          currentChunk = [];
          currentLength = 0;
        }
      }
      currentChunk.push(word);
      currentLength += word.length + 1;
    }

    if (currentChunk.length > 0) {
      chunks.push(
        this.wrapText(currentChunk.join(' '), maxCharsPerLine, maxLines)
      );
    }

    return chunks;
  }

  /**
   * Wrap text into lines
   */
  private wrapText(
    text: string,
    maxCharsPerLine: number,
    maxLines: number
  ): string {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let currentLine: string[] = [];
    let currentLength = 0;

    for (const word of words) {
      if (currentLength + word.length + 1 > maxCharsPerLine) {
        if (currentLine.length > 0) {
          lines.push(currentLine.join(' '));
          currentLine = [];
          currentLength = 0;
        }
      }
      currentLine.push(word);
      currentLength += word.length + 1;
    }

    if (currentLine.length > 0) {
      lines.push(currentLine.join(' '));
    }

    // Limit to max lines
    return lines.slice(0, maxLines).join('\n');
  }

  /**
   * Generate SRT format content
   */
  private generateSRT(entries: SubtitleEntry[]): string {
    return entries
      .map((entry) => {
        const startTimestamp = this.formatTimestamp(entry.startTime);
        const endTimestamp = this.formatTimestamp(entry.endTime);
        return `${entry.index}\n${startTimestamp} --> ${endTimestamp}\n${entry.text}\n`;
      })
      .join('\n');
  }

  /**
   * Format seconds to SRT timestamp (HH:MM:SS,mmm)
   */
  private formatTimestamp(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    const millis = Math.round((seconds % 1) * 1000);

    return `${this.pad(hours)}:${this.pad(minutes)}:${this.pad(secs)},${this.pad(millis, 3)}`;
  }

  /**
   * Pad number with leading zeros
   */
  private pad(num: number, length = 2): string {
    return num.toString().padStart(length, '0');
  }

  /**
   * Ensure temp directory exists
   */
  private async ensureTempDir(): Promise<void> {
    try {
      await mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * Parse SRT file back to entries
   */
  parseSRT(srtContent: string): SubtitleEntry[] {
    const entries: SubtitleEntry[] = [];
    const blocks = srtContent.trim().split(/\n\n+/);

    for (const block of blocks) {
      const lines = block.split('\n');
      if (lines.length < 3) continue;

      const index = parseInt(lines[0], 10);
      const timeMatch = lines[1].match(
        /(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})/
      );

      if (!timeMatch) continue;

      const startTime = this.parseTimestamp(timeMatch[1]);
      const endTime = this.parseTimestamp(timeMatch[2]);
      const text = lines.slice(2).join('\n');

      entries.push({ index, startTime, endTime, text });
    }

    return entries;
  }

  /**
   * Parse SRT timestamp to seconds
   */
  private parseTimestamp(timestamp: string): number {
    const match = timestamp.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
    if (!match) return 0;

    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);
    const millis = parseInt(match[4], 10);

    return hours * 3600 + minutes * 60 + seconds + millis / 1000;
  }
}
