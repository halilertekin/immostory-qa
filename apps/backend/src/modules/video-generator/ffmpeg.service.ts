/**
 * FFmpeg Service
 * Generates videos from images, audio, and subtitles
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import axios from 'axios';

const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);
const unlink = promisify(fs.unlink);

// Set FFmpeg paths in environment before importing
const FFMPEG_PATH = '/opt/homebrew/bin/ffmpeg';
const FFPROBE_PATH = '/opt/homebrew/bin/ffprobe';

if (fs.existsSync(FFMPEG_PATH)) {
  process.env.FFMPEG_PATH = FFMPEG_PATH;
  process.env.FFPROBE_PATH = FFPROBE_PATH;
}

// Import and configure fluent-ffmpeg
import ffmpeg from 'fluent-ffmpeg';

// Set FFmpeg paths explicitly
if (fs.existsSync(FFMPEG_PATH)) {
  ffmpeg.setFfmpegPath(FFMPEG_PATH);
}
if (fs.existsSync(FFPROBE_PATH)) {
  ffmpeg.setFfprobePath(FFPROBE_PATH);
}

// Disable capabilities check
(ffmpeg as any).__capabilitiesChecked = true;

export interface VideoOptions {
  images: string[];
  audioPath: string;
  musicPath?: string;
  musicVolume?: number;
  subtitlesPath?: string;
  duration: number;
  outputPath?: string;
  style: 'reels' | 'landscape' | 'square';
  motionProfile?: 'classic' | 'modern';
  imageDurations?: number[];
  transitionSeconds?: number;
  fadeSeconds?: number;
  onProgress?: (progress: { percent: number; frames: number; time: number }) => void;
  metadata?: {
    price?: string;
    city?: string;
    specs?: string;
  };
  avatarVideoPath?: string;
  avatarConfig?: {
    position: 'left' | 'right';
    scale: number;
  };
}

export interface VideoResult {
  videoPath: string;
  duration: number;
  width: number;
  height: number;
  format: 'mp4';
}

export interface FfprobeData {
  streams: any[];
  format: any;
}

interface VideoSpec {
  width: number;
  height: number;
  fps: number;
}

@Injectable()
export class FFmpegService {
  private readonly logger = new Logger(FFmpegService.name);
  private readonly tempDir: string;

  // Video specifications for different styles
  private readonly specs: Record<string, VideoSpec> = {
    reels: { width: 1080, height: 1920, fps: 30 },
    landscape: { width: 1920, height: 1080, fps: 30 },
    square: { width: 1080, height: 1080, fps: 30 },
  };

  // Ken Burns effect patterns - 12 cinematic presets
  private readonly kenBurnsPatterns = [
    { description: 'Slow zoom in - center', startZoom: 1.0, endZoom: 1.15, panX: 0, panY: 0 },
    { description: 'Slow zoom out - reveal', startZoom: 1.2, endZoom: 1.0, panX: 0, panY: 0 },
    { description: 'Zoom in with pan right', startZoom: 1.0, endZoom: 1.2, panX: 0.1, panY: 0 },
    { description: 'Zoom in with pan left', startZoom: 1.0, endZoom: 1.2, panX: -0.1, panY: 0 },
    { description: 'Zoom out with pan right', startZoom: 1.15, endZoom: 1.0, panX: 0.08, panY: 0 },
    { description: 'Zoom out with pan left', startZoom: 1.15, endZoom: 1.0, panX: -0.08, panY: 0 },
    { description: 'Slow pan right - steady', startZoom: 1.1, endZoom: 1.1, panX: 0.15, panY: 0 },
    { description: 'Slow pan left - steady', startZoom: 1.1, endZoom: 1.1, panX: -0.15, panY: 0 },
    { description: 'Zoom in center - focus', startZoom: 1.0, endZoom: 1.25, panX: 0, panY: 0 },
    { description: 'Zoom out center - reveal', startZoom: 1.3, endZoom: 1.0, panX: 0, panY: 0 },
    { description: 'Diagonal zoom in - down-right', startZoom: 1.0, endZoom: 1.2, panX: 0.05, panY: 0.05 },
    { description: 'Diagonal zoom out - up-left', startZoom: 1.2, endZoom: 1.0, panX: -0.05, panY: -0.05 },
    { description: 'Center reveal with subtle zoom', startZoom: 0.95, endZoom: 1.05, panX: 0, panY: 0 },
  ];

  // Modern Ken Burns patterns - stronger motion, smoother pans
  private readonly kenBurnsModernPatterns = [
    { description: 'Modern slow zoom in', startZoom: 1.02, endZoom: 1.18, panX: 0, panY: 0 },
    { description: 'Modern slow zoom out', startZoom: 1.22, endZoom: 1.02, panX: 0, panY: 0 },
    { description: 'Modern pan right', startZoom: 1.05, endZoom: 1.18, panX: 0.1, panY: 0 },
    { description: 'Modern pan left', startZoom: 1.05, endZoom: 1.18, panX: -0.1, panY: 0 },
    { description: 'Modern tilt down', startZoom: 1.15, endZoom: 1.02, panX: 0, panY: 0.08 },
    { description: 'Modern tilt up', startZoom: 1.05, endZoom: 1.18, panX: 0, panY: -0.08 },
    { description: 'Modern diagonal in', startZoom: 1.08, endZoom: 1.2, panX: 0.06, panY: 0.06 },
    { description: 'Modern diagonal out', startZoom: 1.22, endZoom: 1.05, panX: -0.06, panY: -0.06 },
  ];

  constructor(private readonly config: ConfigService) {
    this.tempDir = path.join(process.cwd(), 'tmp', 'videos');
  }

  /**
   * Generate video from images and audio
   */
  async generateVideo(options: VideoOptions): Promise<VideoResult> {
    const {
      images,
      audioPath,
      musicPath,
      musicVolume,
      subtitlesPath,
      duration,
      outputPath,
      style,
      motionProfile,
      imageDurations,
      transitionSeconds,
      fadeSeconds,
      metadata,
      avatarVideoPath,
      avatarConfig,
      onProgress,
    } = options;

    // Ensure temp directory exists (avoids intermittent output path failures)
    await mkdir(this.tempDir, { recursive: true }).catch(() => { });

    const { paths: resolvedImages, cleanup } = await this.resolveImageInputs(images);
    const durations = this.normalizeDurations(resolvedImages, duration, imageDurations);
    const transition = this.normalizeTransition(transitionSeconds, durations);

    // Always resolve a concrete output path up-front so transition branch can't pass undefined
    const finalOutputPath = outputPath || path.join(this.tempDir, `output_${Date.now()}.mp4`);

    try {
      if (transition > 0 && resolvedImages.length > 1) {
        await this.renderVideoWithTransitions({
          images: resolvedImages,
          durations,
          audioPath,
          musicPath,
          musicVolume,
          subtitlesPath,
          duration,
          outputPath: finalOutputPath,
          style,
          motionProfile,
          transitionSeconds: transition,
          fadeSeconds,
          metadata,
          avatarVideoPath,
          avatarConfig,
          onProgress,
        });
        return {
          videoPath: finalOutputPath,
          duration,
          width: this.specs[style]?.width || 1920,
          height: this.specs[style]?.height || 1080,
          format: 'mp4',
        };
      }

      // Simple render without transitions
      await this.renderSimpleVideo({
        images: resolvedImages,
        durations,
        audioPath,
        musicPath,
        musicVolume,
        subtitlesPath,
        finalOutputPath,
        style,
        motionProfile,
        metadata,
        avatarVideoPath,
        avatarConfig,
        onProgress,
      });

      return {
        videoPath: finalOutputPath,
        duration,
        width: this.specs[style]?.width || 1920,
        height: this.specs[style]?.height || 1080,
        format: 'mp4',
      };
    } finally {
      // await cleanup();
      this.logger.warn('Cleanup DISABLED for debugging (FFmpegService)');
    }
  }

  /**
   * Generate an intro card video clip
   */
  async generateIntro(
    details: {
      price?: string;
      city?: string;
      status?: string;
      bedrooms?: number;
      energy?: string;
    },
    duration: number = 3,
    style: 'reels' | 'landscape' | 'square' = 'reels',
  ): Promise<string> {
    const outputPath = path.join(this.tempDir, `intro_${Date.now()}.mp4`);
    const spec = this.specs[style] || this.specs.reels;

    // Ensure temp directory exists
    await mkdir(this.tempDir, { recursive: true }).catch(() => { });

    const bgColor = 'black';
    const textColor = 'white';

    const lines: string[] = [];
    if (details.status) lines.push(details.status.toUpperCase());
    if (details.city) lines.push(details.city);
    if (details.price) lines.push(details.price);

    let infoLine = '';
    if (details.bedrooms) infoLine += `${details.bedrooms} Beds`;
    if (details.energy) infoLine += ` | EPC: ${details.energy}`;
    if (infoLine) lines.push(infoLine);

    // Build filter chain for text drawing
    // Font sizes reduced to match Remotion renderer (42px primary, 28px secondary)
    const drawTextFilters = lines.map((line, i) => {
      const yPos = spec.height / 2 - (lines.length * 40) / 2 + i * 50;
      const fontSize = i === 0 && details.status ? 42 : 28;

      const fontFile = fs.existsSync('/System/Library/Fonts/Helvetica.ttc')
        ? '/System/Library/Fonts/Helvetica.ttc'
        : process.platform === 'darwin'
          ? 'Arial'
          : 'Sans';

      const fontOpt = fontFile.startsWith('/') ? `:fontfile='${fontFile}'` : `:font='${fontFile}'`;
      // Escape special characters in text
      const escapedLine = line.replace(/'/g, "\\'").replace(/:/g, '\\:');

      return `drawtext=text='${escapedLine}'${fontOpt}:fontcolor=${textColor}:fontsize=${fontSize}:x=(w-text_w)/2:y=${yPos}:shadowcolor=black:shadowx=2:shadowy=2`;
    }).join(',');

    // Try multiple approaches for intro generation with robust error handling
    const introPath = await this.generateIntroWithMultipleApproaches(
      outputPath,
      spec,
      bgColor,
      drawTextFilters,
      duration
    );

    // Ensure intro has an audio track so concat doesn't drop audio later
    await this.ensureSilentAudioTrack(introPath, duration);
    return introPath;
  }

  /**
   * Try multiple approaches for intro generation with fallbacks
   * This prevents backend crashes from Lavfi format errors
   */
  private async generateIntroWithMultipleApproaches(
    outputPath: string,
    spec: VideoSpec,
    bgColor: string,
    drawTextFilters: string,
    duration: number,
  ): Promise<string> {
    // Approach 1: Try Lavfi virtual input (original method)
    try {
      this.logger.log('Attempting intro generation with Lavfi...');
      return await this.generateIntroWithLavfi(outputPath, spec, bgColor, drawTextFilters, duration);
    } catch (lavfiError) {
      this.logger.warn(`Lavfi intro generation failed: ${lavfiError.message}`);

      // Approach 2: Try image-based fallback
      try {
        this.logger.log('Attempting intro generation with image-based fallback...');
        return await this.generateIntroWithImage(outputPath, spec, bgColor, drawTextFilters, duration);
      } catch (imageError) {
        this.logger.warn(`Image-based intro generation failed: ${imageError.message}`);

        // Approach 3: Try minimal intro (black screen only)
        try {
          this.logger.log('Attempting minimal intro generation (black screen only)...');
          return await this.generateMinimalFallback(outputPath, spec, duration);
        } catch (minimalError) {
          this.logger.error(`All intro generation methods failed: ${minimalError.message}`);
          // As a last resort, create a blank video without any processing
          return await this.createBlankFallbackVideo(outputPath, spec, duration);
        }
      }
    }
  }

  /**
   * Generate intro using lavfi virtual input
   */
  private async generateIntroWithLavfi(
    outputPath: string,
    spec: VideoSpec,
    bgColor: string,
    drawTextFilters: string,
    duration: number,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const lavfiInput = `color=c=${bgColor}:s=${spec.width}x${spec.height}:r=${spec.fps}:d=${duration}`;

      ffmpeg()
        .input(lavfiInput)
        .inputFormat('lavfi')
        .complexFilter(drawTextFilters ? `[0:v]${drawTextFilters}[vout]` : '[0:v]copy[vout]')
        .outputOptions([
          '-map', '[vout]',
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-tune', 'zerolatency',
          '-pix_fmt', 'yuv420p',
          '-t', `${duration}`,
        ])
        .on('error', (err) => {
          this.logger.error(`Lavfi intro generation error: ${err.message}`);
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Intro generated with lavfi: ${outputPath}`);
          resolve(outputPath);
        })
        .save(outputPath);
    });
  }

  /**
   * Fallback: Generate intro using a temporary solid color image
   * With robust error handling to prevent backend crashes
   */
  private async generateIntroWithImage(
    outputPath: string,
    spec: VideoSpec,
    bgColor: string,
    drawTextFilters: string,
    duration: number,
  ): Promise<string> {
    // Create a temporary black image using ffmpeg
    const tempImagePath = path.join(this.tempDir, `intro_bg_${Date.now()}.png`);

    // First, create a solid color image
    await new Promise<void>((resolve) => {
      const { execSync } = require('child_process');
      try {
        execSync(
          `"${FFMPEG_PATH}" -y -f lavfi -i "color=c=${bgColor}:s=${spec.width}x${spec.height}:d=1" -frames:v 1 "${tempImagePath}"`,
          { stdio: 'pipe' }
        );
        resolve();
      } catch (e) {
        // If lavfi doesn't work even with CLI, create a simple black PNG manually
        this.logger.warn('Creating fallback black image manually');
        // Create a minimal valid PNG (1x1 black pixel, will be scaled)
        const blackPng = Buffer.from([
          0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
          0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
          0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
          0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0x60, 0x60, 0x60, 0x00,
          0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27, 0x0A, 0x00, 0x00, 0x00,
          0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
        ]);
        fs.writeFileSync(tempImagePath, blackPng);
        resolve();
      }
    });

    // Try with drawtext filters first, then fallback to plain video
    return this.tryIntroWithFilters(outputPath, tempImagePath, spec, drawTextFilters, duration)
      .catch(async (err) => {
        this.logger.warn(`Intro with text failed, generating plain intro: ${err.message}`);
        return this.generatePlainIntro(outputPath, tempImagePath, spec, duration);
      })
      .finally(async () => {
        // Cleanup temp image
        await unlink(tempImagePath).catch(() => { });
      });
  }

  /**
   * Try generating intro with text filters
   */
  private async tryIntroWithFilters(
    outputPath: string,
    tempImagePath: string,
    spec: VideoSpec,
    drawTextFilters: string,
    duration: number,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(tempImagePath)
        .inputOptions(['-loop', '1', '-t', `${duration}`]);

      // Build filter chain carefully
      let filterChain = `scale=${spec.width}:${spec.height}`;
      if (drawTextFilters && drawTextFilters.length > 0) {
        filterChain += `,${drawTextFilters}`;
      }

      command
        .videoFilters(filterChain)
        .outputOptions([
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-tune', 'zerolatency',
          '-pix_fmt', 'yuv420p',
          '-t', `${duration}`,
        ])
        .on('start', (cmd) => this.logger.debug(cmd))
        .on('error', (err) => {
          this.logger.error(`Intro with filters error: ${err.message}`);
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Intro generated with filters: ${outputPath}`);
          resolve(outputPath);
        })
        .save(outputPath);
    });
  }

  /**
   * Generate plain black intro without any text (ultimate fallback)
   */
  private async generatePlainIntro(
    outputPath: string,
    tempImagePath: string,
    spec: VideoSpec,
    duration: number,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(tempImagePath)
        .inputOptions(['-loop', '1', '-t', `${duration}`])
        .videoFilters(`scale=${spec.width}:${spec.height}`)
        .outputOptions([
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-tune', 'zerolatency',
          '-pix_fmt', 'yuv420p',
          '-t', `${duration}`,
        ])
        .on('start', (cmd) => this.logger.debug(cmd))
        .on('error', (err) => {
          this.logger.error(`Plain intro generation error: ${err.message}`);
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Plain intro generated (no text): ${outputPath}`);
          resolve(outputPath);
        })
        .save(outputPath);
    });
  }

  /**
   * Render video with Ken Burns motion effects
   */
  async generateVideoWithKenBurns(
    images: string[],
    options: {
      duration: number;
      fps?: number;
      width?: number;
      height?: number;
      outputPath: string;
      style?: 'reels' | 'landscape' | 'square';
      motionProfile?: 'classic' | 'modern';
      audioPath?: string;
      subtitlesPath?: string;
    },
  ): Promise<string> {
    const { duration, fps = 30, width = 1080, height = 1920, outputPath, style = 'reels' } = options;

    const imageCount = images.length;
    const framesPerImage = Math.floor((duration * fps) / imageCount);
    const totalFrames = framesPerImage * imageCount;

    return new Promise((resolve, reject) => {
      const filters: string[] = [];

      images.forEach((imagePath, index) => {
        // Select Ken Burns pattern cyclically
        const pattern = this.kenBurnsPatterns[index % this.kenBurnsPatterns.length];

        // Build zoom expression with sine easing
        const zoomExpr = this.buildKenBurnsZoomExpr(pattern.startZoom, pattern.endZoom, framesPerImage);

        // Build pan expression with sine easing
        const panXExpr = this.buildKenBurnsPanExpr('x', pattern.panX, framesPerImage);
        const panYExpr = this.buildKenBurnsPanExpr('y', pattern.panY, framesPerImage);

        // Zoompan filter for Ken Burns effect with improved quality
        // Use higher duration and fps for smoother interpolation
        const zoompanDuration = framesPerImage + 2; // Add buffer frames for smoother transitions
        filters.push(
          `[${index}:v]scale=${width}:${height} ${zoomExpr},${panXExpr},fps=${fps}:d=${zoompanDuration}:s=${width}x${height}:format=yuv420p[zn${index}]`,
        );
      });

      // Concatenate all images with Ken Burns effects using n filter
      const zoompanInputs = images.map((_, i) => `[zn${i}:v]`).join('');
      filters.push(`${zoompanInputs}concat=n=${images.length}:v=${fps}:a=1[vid]`);

      // Apply padding if needed for aspect ratio
      filters.push(`[vid]scale=${width}:${height}:force_original_aspect_ratio=decrease,padcolor=black`);

      // Hardware acceleration if available
      filters.push('[vid]format=yuv420p');

      // H.264 encoding
      filters.push(
        `[vid]scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=+il_kmc:flags=+il_cmpr`,
        '[vid]format=yuv420p',
      );

      const command = ffmpeg()
        .complexFilter(filters.join(';'))
        .outputOptions([
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-tune', 'zerolatency',
          '-crf', '23',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'copy',
          '-shortest',
        ])
        .output(outputPath)
        .on('error', (err) => {
          this.logger.error(`Ken Burns rendering error: ${err.message}`);
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Ken Burns video generated: ${outputPath}`);
          resolve(outputPath);
        })
        .run();
    });
  }

  /**
   * Build zoom expression with cubic bezier easing for ultra-smooth motion
   * Uses cubic-bezier(0.33, 0, 0.67, 1) like Remotion
   */
  private buildKenBurnsZoomExpr(startZoom: number, endZoom: number, frames: number): string {
    const zoomDelta = endZoom - startZoom;
    // Cubic bezier easing: smooth in-out with less acceleration at start/end
    // Formula: 3t² - 2t³ for 0-1 range, adapted for FFmpeg expression
    const t = `on/${frames}`;
    const easingExpr = `(${t}*${t}*(3-2*${t}))`; // smoothstep equivalent
    return `${startZoom}+${zoomDelta}*${easingExpr}`;
  }

  /**
   * Build pan expression with cubic bezier easing
   */
  private buildKenBurnsPanExpr(dimension: 'x' | 'y', panAmount: number, frames: number): string {
    const dimSize = dimension === 'x' ? 'iw' : 'ih';
    const centerExpr = `${dimSize}/2-(${dimSize}/zoom/2)`;
    if (panAmount === 0) return centerExpr;

    // Cubic bezier easing for smooth pan
    const t = `on/${frames}`;
    const easingExpr = `(${t}*${t}*(3-2*${t}))`;
    return `${centerExpr}+${panAmount}*${dimSize}*${easingExpr}`;
  }

  private getSubtitleFontSize(width: number, height: number): number {
    if (height > width) return 11; // portrait
    if (height === width) return 12; // square
    return 13; // landscape
  }

  private getSubtitleMargin(width: number, height: number): number {
    if (height > width) return 42;
    if (height === width) return 32;
    return 24;
  }

  private buildSubtitleFilter(subtitlesPath?: string, width?: number, height?: number): string | null {
    if (!subtitlesPath || !fs.existsSync(subtitlesPath) || !width || !height) return null;
    const marginV = this.getSubtitleMargin(width, height);
    const fontSize = this.getSubtitleFontSize(width, height);
    const subtitleStyle = [
      'FontName=Arial',
      `FontSize=${fontSize}`,
      'PrimaryColour=&HFFFFFF&',
      'OutlineColour=&H000000&',
      'BorderStyle=3',
      'Outline=2',
      'Shadow=1',
      `MarginV=${marginV}`,
    ].join(',');

    return `subtitles='${subtitlesPath}':force_style='${subtitleStyle}'`;
  }

  /**
   * Render video with transitions between images
   */
  private async renderVideoWithTransitions(options: any): Promise<void> {
    const {
      images,
      durations,
      audioPath,
      musicPath,
      musicVolume,
      subtitlesPath,
      duration,
      outputPath,
      width,
      height,
      fps,
      transitionSeconds,
      fadeSeconds,
      metadata,
      motionProfile,
      style,
      avatarVideoPath,
      avatarConfig,
      onProgress,
    } = options;

    this.logger.log(
      `Rendering video with transitions: ${images.length} images, ${duration}s total, ${transitionSeconds}s transitions`,
    );

    const finalOutputPath =
      outputPath || path.join(this.tempDir, `output_${Date.now()}.mp4`);

    // Implementation details...
    // This method handles the actual FFmpeg rendering with transitions
    // For now, fallback to simple render
    await this.renderSimpleVideo({
      images,
      durations,
      audioPath,
      musicPath,
      musicVolume,
      subtitlesPath,
      finalOutputPath,
      style: style || 'reels',
      metadata,
      motionProfile,
      avatarVideoPath,
      avatarConfig,
      onProgress,
    });
  }

  /**
   * Render simple video without transitions
   * Uses concat demuxer approach to avoid complex filter graph errors (code 234)
   */
  private async renderSimpleVideo(options: {
    images: string[];
    durations: number[];
    audioPath: string;
    musicPath?: string;
    musicVolume?: number;
    subtitlesPath?: string;
    finalOutputPath: string;
    style?: 'reels' | 'landscape' | 'square';
    metadata?: any;
    motionProfile?: 'classic' | 'modern';
    avatarVideoPath?: string;
    avatarConfig?: {
      position: 'left' | 'right';
      scale: number;
    };
    onProgress?: (progress: { percent: number; frames: number; time: number }) => void;
  }): Promise<string> {
    const { images, durations, audioPath, musicPath, musicVolume, subtitlesPath, finalOutputPath, style = 'reels', motionProfile, avatarVideoPath, avatarConfig, onProgress } = options;
    const spec = this.specs[style] || this.specs.landscape;

    this.logger.log(`Rendering simple video (concat strategy): ${images.length} images`);

    // Step 1: Render each image to a temporary video part
    const videoParts: string[] = [];
    const concurrency = 3; // Process 3 images at a time to manage load

    for (let i = 0; i < images.length; i += concurrency) {
      const chunk = images.slice(i, i + concurrency);

      await Promise.all(chunk.map(async (imagePath, idx) => {
        const globalIndex = i + idx;
        const duration = durations[globalIndex];
        const partPath = path.join(this.tempDir, `part_${Date.now()}_${globalIndex}.mp4`);
        videoParts[globalIndex] = partPath; // Maintain order

        const baseFilter = [
          `scale=${spec.width}:${spec.height}:force_original_aspect_ratio=decrease`,
          `pad=${spec.width}:${spec.height}:(ow-iw)/2:(oh-ih)/2:black`,
          `setsar=1`,
          `format=yuv420p`,
        ].join(',');

        const useKenBurns = motionProfile === 'classic' || motionProfile === 'modern';
        const patternSet = motionProfile === 'modern' ? this.kenBurnsModernPatterns : this.kenBurnsPatterns;
        const frames = Math.max(1, Math.round(duration * spec.fps));
        const pattern = patternSet[globalIndex % patternSet.length];
        const zoomExpr = this.buildKenBurnsZoomExpr(pattern.startZoom, pattern.endZoom, frames);
        const panXExpr = this.buildKenBurnsPanExpr('x', pattern.panX, frames);
        const panYExpr = this.buildKenBurnsPanExpr('y', pattern.panY, frames);
        const kenBurnsFilter = [
          `scale=${spec.width}:${spec.height}:force_original_aspect_ratio=increase`,
          `crop=${spec.width}:${spec.height}`,
          // Add fps=1 to zoompan to fix frame jitter - input is 1 frame, output fps controls smoothness
          `zoompan=z='${zoomExpr}':x='${panXExpr}':y='${panYExpr}':d=${frames}:s=${spec.width}x${spec.height}:fps=${spec.fps}`,
          `format=yuv420p`,
        ].join(',');

        const renderWithFilters = async (filters: string) => {
          await new Promise<void>((resolve, reject) => {
            ffmpeg()
              .input(imagePath)
              .inputOptions(['-loop', '1', '-t', `${duration}`])
              .videoFilters(filters)
              .outputOptions([
                '-c:v', 'libx264',
                '-preset', 'fast',
                '-tune', 'stillimage', // Better for image-to-video, reduces jitter
                '-crf', '23',
                '-pix_fmt', 'yuv420p',
                '-t', `${duration}`,
              ])
              .output(partPath)
              .on('start', (cmd) => {
                this.logger.log(`FFmpeg part ${globalIndex} cmd: ${cmd}`);
              })
              .on('error', (err) => {
                this.logger.error(`Error rendering part ${globalIndex}: ${err.message}`);
                reject(err);
              })
              .on('end', () => resolve())
              .run();
          });
        };

        try {
          await renderWithFilters(useKenBurns ? kenBurnsFilter : baseFilter);
        } catch (err: any) {
          const message = err?.message || '';
          if (message.includes('filtergraph') || message.includes('Invalid argument')) {
            this.logger.warn(`Retrying part ${globalIndex} with base filters`);
            await renderWithFilters(baseFilter);
          } else {
            throw err;
          }
        }

        // Report progress roughly
        if (onProgress) {
          const percent = ((globalIndex + 1) / images.length) * 50; // First 50% is creating parts
          onProgress({ percent, frames: 0, time: 0 });
        }
      }));
    }

    try {
      // Step 2: Concatenate parts
      const concatenatedVideoPath = path.join(this.tempDir, `concat_${Date.now()}.mp4`);
      await this.concatVideos(videoParts, concatenatedVideoPath);

      if (onProgress) onProgress({ percent: 70, frames: 0, time: 0 });

      // Step 3: Add audio and subtitles
      const muxedVideoPath = avatarVideoPath
        ? path.join(this.tempDir, `muxed_${Date.now()}.mp4`)
        : finalOutputPath;

      await this.muxAudioAndSubtitles({
        videoPath: concatenatedVideoPath,
        audioPath,
        musicPath,
        musicVolume,
        subtitlesPath,
        outputPath: muxedVideoPath,
      });

      // Step 4: Composite avatar video overlay (if enabled)
      if (avatarVideoPath && avatarConfig) {
        if (onProgress) onProgress({ percent: 90, frames: 0, time: 0 });
        await this.compositeAvatarOverlay({
          baseVideoPath: muxedVideoPath,
          avatarVideoPath,
          outputPath: finalOutputPath,
          style,
          avatarConfig,
        });
        // Cleanup intermediate muxed video
        try {
          await unlink(muxedVideoPath);
        } catch (e) {
          this.logger.warn('Failed to cleanup intermediate muxed video', e);
        }
      }

      if (onProgress) onProgress({ percent: 100, frames: 0, time: 0 });
      this.logger.log(`Video fully rendered: ${finalOutputPath}`);

      // Cleanup intermediate files
      try {
        await Promise.all([
          ...videoParts.map(p => unlink(p).catch(() => { })),
          unlink(concatenatedVideoPath).catch(() => { })
        ]);
      } catch (e) {
        // Ignore cleanup errors
      }

      return finalOutputPath;
    } catch (error) {
      // Cleanup on error
      try {
        await Promise.all(videoParts.map(p => unlink(p).catch(() => { })));
      } catch (e) { }
      throw error;
    }
  }

  /**
   * Normalize durations for images
   */
  private normalizeDurations(images: string[], totalDuration: number, providedDurations?: number[]): number[] {
    if (providedDurations && providedDurations.length === images.length) {
      return providedDurations;
    }
    const equalDuration = totalDuration / images.length;
    return images.map(() => equalDuration);
  }

  /**
   * Normalize transition duration
   */
  private normalizeTransition(provided: number | undefined, durations: number[]): number {
    if (typeof provided === 'number') return provided;
    // Default to 0.6s or 5% of shortest duration
    const minDuration = Math.min(...durations);
    return provided || Math.min(0.6, minDuration * 0.05);
  }

  /**
   * Helper to sum array
   */
  private sum(arr: number[], end?: number): number {
    return arr.slice(0, end).reduce((a, b) => a + b, 0);
  }

  private async resolveImageInputs(images: string[]): Promise<{
    paths: string[];
    cleanup: () => Promise<void>;
  }> {
    const resolved: string[] = new Array(images.length);
    const tempFiles: string[] = [];

    const isRemote = (value: string) => value.startsWith('http://') || value.startsWith('https://');

    const downloadOne = async (url: string, index: number): Promise<void> => {
      const ext = (() => {
        try {
          const parsed = new URL(url);
          const fromPath = path.extname(parsed.pathname);
          return fromPath || '.jpg';
        } catch {
          return '.jpg';
        }
      })();

      const filePath = path.join(this.tempDir, `img_${Date.now()}_${index}${ext}`);
      const response = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 20000,
        maxContentLength: 50 * 1024 * 1024,
      });
      await writeFile(filePath, response.data);
      tempFiles.push(filePath);
      resolved[index] = filePath;
    };

    const concurrency = 4;
    for (let i = 0; i < images.length; i += concurrency) {
      const chunk = images.slice(i, i + concurrency);
      await Promise.all(
        chunk.map((img, idx) => {
          const realIndex = i + idx;
          if (!isRemote(img)) {
            resolved[realIndex] = img;
            return Promise.resolve();
          }
          return downloadOne(img, realIndex);
        }),
      );
    }

    return {
      paths: resolved,
      cleanup: async () => {
        await Promise.all(tempFiles.map((file) => unlink(file).catch(() => { })));
      },
    };
  }

  async resolveAudioInput(input: string): Promise<{ path: string; cleanup: () => Promise<void> }> {
    if (!input) {
      return { path: input, cleanup: async () => undefined };
    }

    const isRemote = input.startsWith('http://') || input.startsWith('https://');
    if (!isRemote) {
      return { path: input, cleanup: async () => undefined };
    }

    await mkdir(this.tempDir, { recursive: true }).catch(() => { });

    const ext = (() => {
      try {
        const parsed = new URL(input);
        const fromPath = path.extname(parsed.pathname);
        return fromPath || '.mp3';
      } catch {
        return '.mp3';
      }
    })();

    const filePath = path.join(this.tempDir, `music_${Date.now()}${ext}`);
    const response = await axios.get(input, {
      responseType: 'arraybuffer',
      timeout: 20000,
      maxContentLength: 50 * 1024 * 1024,
    });
    await writeFile(filePath, response.data);

    return {
      path: filePath,
      cleanup: async () => {
        await unlink(filePath).catch(() => { });
      },
    };
  }

  async resolveVideoInput(input: string): Promise<{ path: string; cleanup: () => Promise<void> }> {
    if (!input) {
      return { path: input, cleanup: async () => undefined };
    }

    const isRemote = input.startsWith('http://') || input.startsWith('https://');
    if (!isRemote) {
      return { path: input, cleanup: async () => undefined };
    }

    await mkdir(this.tempDir, { recursive: true }).catch(() => { });

    const ext = (() => {
      try {
        const parsed = new URL(input);
        const fromPath = path.extname(parsed.pathname);
        return fromPath || '.mp4';
      } catch {
        return '.mp4';
      }
    })();

    const filePath = path.join(this.tempDir, `video_${Date.now()}${ext}`);
    const response = await axios.get(input, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxContentLength: 200 * 1024 * 1024,
    });
    await writeFile(filePath, response.data);

    return {
      path: filePath,
      cleanup: async () => {
        await unlink(filePath).catch(() => { });
      },
    };
  }

  private parseFfmpegTimemark(timemark: string): number {
    // Format: HH:MM:SS.xx
    const parts = timemark.split(':');
    if (parts.length !== 3) return 0;
    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);
    const seconds = Number(parts[2]);
    if ([hours, minutes, seconds].some((v) => Number.isNaN(v))) return 0;
    return hours * 3600 + minutes * 60 + seconds;
  }

  /**
   * Get video metadata using ffprobe
   */
  async getVideoMetadata(videoPath: string): Promise<FfprobeData> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(videoPath, (err: any, metadata: FfprobeData) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(metadata);
      });
    });
  }

  private async ensureSilentAudioTrack(videoPath: string, duration: number): Promise<void> {
    try {
      const metadata = await this.getVideoMetadata(videoPath);
      const hasAudio = metadata.streams?.some((s) => s.codec_type === 'audio');
      if (hasAudio) return;
    } catch (err) {
      this.logger.warn(`Failed to inspect intro audio stream: ${err?.message || err}`);
      // Continue with adding audio to be safe
    }

    // Try to add silent audio using lavfi, but skip if not available
    try {
      const tempPath = path.join(this.tempDir, `intro_audio_${Date.now()}.mp4`);
      await new Promise<void>((resolve, reject) => {
        ffmpeg()
          .input(videoPath)
          .input('anullsrc=channel_layout=stereo:sample_rate=44100')
          .inputFormat('lavfi')
          .outputOptions([
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-ar', '44100',
            '-ac', '2',
            '-t', `${duration}`,
            '-shortest',
            '-movflags', '+faststart',
          ])
          .on('error', (err) => {
            this.logger.warn(`Failed to add silent audio to intro (lavfi not available): ${err.message}`);
            // Resolve instead of reject to prevent crash
            resolve();
          })
          .on('end', () => resolve())
          .save(tempPath);
      });

      // Only rename if the file was created successfully
      try {
        await fs.promises.access(tempPath);
        await fs.promises.rename(tempPath, videoPath);
      } catch {
        // File wasn't created, skip the rename
      }
    } catch (err) {
      this.logger.warn(`Silent audio addition skipped: ${err?.message || err}`);
      // Continue without silent audio - intro video is still valid
    }
  }

  /**
   * Composite avatar video overlay on base video
   */
  private async compositeAvatarOverlay(options: {
    baseVideoPath: string;
    avatarVideoPath: string;
    outputPath: string;
    style: 'reels' | 'landscape' | 'square';
    avatarConfig: {
      position: 'left' | 'right';
      scale: number;
    };
  }): Promise<void> {
    const { baseVideoPath, avatarVideoPath, outputPath, style, avatarConfig } = options;
    const spec = this.specs[style] || this.specs.reels;

    this.logger.log(`Compositing avatar overlay: position=${avatarConfig.position}, scale=${avatarConfig.scale}`);

    // Calculate avatar dimensions (30-40% of screen width based on scale)
    const baseWidth = spec.width;
    const baseHeight = spec.height;
    const avatarWidthPercent = 0.3 + (avatarConfig.scale - 0.5) * 0.2; // 0.3-0.5 based on scale 0.5-1.0
    const avatarWidth = Math.floor(baseWidth * avatarWidthPercent);
    // Avatar videos are typically portrait (9:16), so maintain that aspect ratio
    // If avatar is portrait, height should be taller than width
    const avatarAspectRatio = 9 / 16; // Portrait aspect ratio
    const avatarHeight = Math.floor(avatarWidth / avatarAspectRatio);

    // Calculate position (left or right bottom)
    const xPosition = avatarConfig.position === 'left'
      ? Math.floor(baseWidth * 0.05) // 5% from left edge
      : Math.floor(baseWidth - avatarWidth - baseWidth * 0.05); // 5% from right edge
    const yPosition = Math.floor(baseHeight - avatarHeight - baseHeight * 0.05); // 5% from bottom

    // Build FFmpeg complex filter for overlay
    // [0:v] is base video, [1:v] is avatar video
    // Scale avatar to target size, then overlay at position
    const filterComplex = [
      `[1:v]scale=${avatarWidth}:${avatarHeight}[avatar_scaled]`,
      `[0:v][avatar_scaled]overlay=${xPosition}:${yPosition}:shortest=1[outv]`,
    ].join(';');

    return new Promise<void>((resolve, reject) => {
      ffmpeg()
        .input(baseVideoPath)
        .input(avatarVideoPath)
        .complexFilter(filterComplex)
        .outputOptions([
          '-map', '[outv]',
          '-map', '0:a?', // Copy audio from base video
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', '23',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'copy',
        ])
        .output(outputPath)
        .on('start', (cmd) => {
          this.logger.log(`FFmpeg avatar composite cmd: ${cmd}`);
        })
        .on('error', (err) => {
          this.logger.error(`Error compositing avatar overlay: ${err.message}`);
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Avatar overlay composited: ${outputPath}`);
          resolve();
        })
        .run();
    });
  }

  async muxAudioAndSubtitles(options: {
    videoPath: string;
    audioPath: string;
    musicPath?: string;
    musicVolume?: number;
    subtitlesPath?: string;
    outputPath: string;
  }): Promise<{ videoPath: string; width: number; height: number }> {
    this.logger.log(`Muxing audio: video=${options.videoPath}, audio=${options.audioPath}, music=${options.musicPath}`);
    if (fs.existsSync(options.audioPath)) {
      const stats = fs.statSync(options.audioPath);
      this.logger.log(`Audio file exists, size=${stats.size} bytes`);
    } else {
      this.logger.error(`Audio file MISSING: ${options.audioPath}`);
    }

    const metadata = await this.getVideoMetadata(options.videoPath);
    const stream = metadata.streams.find((s) => s.codec_type === 'video') as any;
    const width = stream?.width ?? 1080;
    const height = stream?.height ?? 1920;
    const subtitleFilter = this.buildSubtitleFilter(options.subtitlesPath, width, height);
    const defaultVolumeRaw = this.config.get<number>('MUSIC_DEFAULT_VOLUME', 0.2);
    const defaultVolume = Number.isFinite(defaultVolumeRaw) ? defaultVolumeRaw : 0.2;
    const musicVolume =
      typeof options.musicVolume === 'number'
        ? Math.min(1, Math.max(0, options.musicVolume))
        : defaultVolume;

    const runMux = async (useSubtitles: boolean, useMusic: boolean) => {
      const debugFile = path.join(this.tempDir, '../ffmpeg_debug.log');
      const logToFile = (msg: string) => {
        try { fs.appendFileSync(debugFile, `[${new Date().toISOString()}] ${msg}\n`); } catch (e) { }
      };

      await new Promise<void>((resolve, reject) => {
        let command = ffmpeg()
          .input(options.videoPath)
          .input(options.audioPath);

        const stderrLines: string[] = [];
        const filters: string[] = [];
        const withSubtitles = useSubtitles && !!subtitleFilter;
        const withMusic = useMusic && !!options.musicPath;

        logToFile(`Starting mux: video=${options.videoPath} audio=${options.audioPath} music=${options.musicPath}`);
        logToFile(`Options: withSubtitles=${withSubtitles} withMusic=${withMusic} musicVolume=${musicVolume}`);

        if (withSubtitles) {
          filters.push(`[0:v]${subtitleFilter}[v]`);
        }

        if (withMusic) {
          command = command
            .input(options.musicPath!)
            .inputOptions(['-stream_loop', '-1']);
          filters.push(`[1:a]volume=1.0[voice]`);
          filters.push(`[2:a]volume=${musicVolume}[music]`);
          filters.push(`[voice][music]amix=inputs=2:duration=first:dropout_transition=2[a]`);
        }

        if (filters.length > 0) {
          command = command.complexFilter(filters);
        }

        command
          .outputOptions([
            '-map',
            withSubtitles ? '[v]' : '0:v:0',
            '-map',
            withMusic ? '[a]' : '1:a:0',
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '23',
            '-profile:v',
            'main',
            '-level',
            '3.1',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-ar',
            '44100',
            '-ac',
            '2',
            '-shortest',
            '-movflags',
            '+faststart',
          ])
          .output(options.outputPath)
          .on('start', (cmd) => {
            this.logger.log(`FFmpeg mux cmd: ${cmd}`);
            logToFile(`CMD: ${cmd}`);
          })
          .on('stderr', (line) => {
            if (stderrLines.length > 50) stderrLines.shift();
            stderrLines.push(line);
            // logToFile(`STDERR: ${line}`); // Too verbose maybe?
          })
          .on('error', (err) => {
            if (stderrLines.length > 0) {
              this.logger.warn(`FFmpeg mux stderr (tail): ${stderrLines.join(' | ')}`);
              logToFile(`ERROR STDERR: ${stderrLines.join('\n')}`);
            }
            logToFile(`ERROR: ${err.message}`);
            reject(err);
          })
          .on('end', () => {
            logToFile('SUCCESS');
            resolve();
          })
          .run();
      });
    };

    try {
      await runMux(true, true);
    } catch (error: any) {
      const message = error?.message || '';
      if (message.includes('filtergraph') || message.includes('Invalid argument')) {
        this.logger.warn('Mux failed with filters; retrying without subtitles/music');
        try {
          await runMux(true, false);
          return { videoPath: options.outputPath, width, height };
        } catch (subError: any) {
          this.logger.warn(`Mux without music failed: ${subError?.message || subError}`);
        }
        await runMux(false, false);
      } else {
        throw error;
      }
    }

    return {
      videoPath: options.outputPath,
      width,
      height,
    };
  }

  /**
   * Concatenate multiple videos into one
   * Uses demuxer approach for better compatibility with mixed audio/video
   */
  async concatVideos(videoPaths: string[], outputPath: string): Promise<string> {
    this.logger.log(`Concatenating ${videoPaths.length} videos`);

    return new Promise((resolve, reject) => {
      // Create concat list file for demuxer
      const concatListPath = outputPath + '.txt';
      const concatListContent = videoPaths.map(p => `file '${p.replace(/'/g, "\\'")}'`).join('\n');

      fs.writeFileSync(concatListPath, concatListContent);

      ffmpeg()
        .input(concatListPath)
        .inputOptions([
          '-f', 'concat',
          '-safe', '0',
          '-protocol_whitelist', 'file,pipe'
        ])
        .outputOptions([
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-b:a', '192k',
        ])
        .output(outputPath)
        .on('error', (err) => {
          this.logger.error(`Video concatenation error: ${err.message}`);
          // Cleanup concat list
          try { fs.unlinkSync(concatListPath); } catch (e) { }
          reject(err);
        })
        .on('end', () => {
          this.logger.log(`Videos concatenated: ${outputPath}`);
          // Cleanup concat list
          try { fs.unlinkSync(concatListPath); } catch (e) { }
          resolve(outputPath);
        })
        .run();
    });
  }

  /**
   * Generate minimal fallback intro (black screen without text)
   * Third fallback approach when image-based methods fail
   */
  private async generateMinimalFallback(
    outputPath: string,
    spec: VideoSpec,
    duration: number,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const tempImagePath = path.join(this.tempDir, `intro_minimal_${Date.now()}.png`);

      // Create a minimal 1x1 black PNG
      const blackPng = Buffer.from([
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
        0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0x60, 0x60, 0x60, 0x00,
        0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27, 0x0A, 0x00, 0x00, 0x00,
        0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
      ]);

      try {
        fs.writeFileSync(tempImagePath, blackPng);

        ffmpeg()
          .input(tempImagePath)
          .inputOptions(['-loop', '1', '-t', `${duration}`])
          .videoFilters(`scale=${spec.width}:${spec.height}`)
          .outputOptions([
            '-c:v', 'libx264',
            '-preset', 'fast',
            '-tune', 'zerolatency',
            '-pix_fmt', 'yuv420p',
            '-t', `${duration}`,
          ])
          .on('error', (err) => {
            this.logger.error(`Minimal intro generation error: ${err.message}`);
            reject(err);
          })
          .on('end', () => {
            this.logger.log(`Minimal intro generated: ${outputPath}`);
            // Cleanup temp file
            unlink(tempImagePath).catch(() => { });
            resolve(outputPath);
          })
          .save(outputPath);
      } catch (e) {
        unlink(tempImagePath).catch(() => { });
        reject(e);
      }
    });
  }

  /**
   * Create blank fallback video (ultimate fallback)
   * Creates a solid color video without any FFmpeg processing
   */
  private async createBlankFallbackVideo(
    outputPath: string,
    spec: VideoSpec,
    duration: number,
  ): Promise<string> {
    this.logger.warn('Using ultimate fallback: creating blank video with minimal processing');

    return new Promise((resolve, reject) => {
      try {
        // Use FFmpeg with color source directly (no text, no complex filters)
        ffmpeg()
          .input(`color=c=black:s=${spec.width}x${spec.height}:r=${spec.fps}:d=${duration}`)
          .inputFormat('lavfi')
          .outputOptions([
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-tune', 'zerolatency',
            '-pix_fmt', 'yuv420p',
            '-t', `${duration}`,
            '-frames:v', `${spec.fps * duration}`,
          ])
          .on('error', (err) => {
            this.logger.error(`Blank fallback video error: ${err.message}`);
            reject(err);
          })
          .on('end', () => {
            this.logger.log(`Blank fallback video created: ${outputPath}`);
            resolve(outputPath);
          })
          .save(outputPath);
      } catch (e) {
        this.logger.error('All fallback methods failed, video generation impossible');
        reject(e);
      }
    });
  }
}
