/**
 * Intro/Outro Service
 * Manages video templates and video composition
 */

import { Injectable, Logger, NotFoundException, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and } from 'drizzle-orm';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { videoTemplates, VideoTemplate, NewVideoTemplate } from '@dakdak/database';
import { StorageService } from '../storage/storage.service';
import { TemplateType, IntroOutroSettings } from '@dakdak/shared';
import * as path from 'path';
import * as fs from 'fs';
import { promisify } from 'util';
import { exec } from 'child_process';

const execPromise = promisify(exec);

export interface CompositionOptions {
  intro?: IntroOutroSettings;
  main: {
    videoPath: string;
    duration: number;
  };
  outro?: IntroOutroSettings;
  outputPath: string;
}

export interface CompositionResult {
  outputPath: string;
  totalDuration: number;
}

@Injectable()
export class IntroOutroService {
  private readonly logger = new Logger(IntroOutroService.name);
  private readonly maxIntroDuration: number;
  private readonly maxOutroDuration: number;
  private readonly tempDir: string;

  constructor(
    private readonly config: ConfigService,
    @Inject(DATABASE_CONNECTION) private readonly db: any,
    private readonly storageService: StorageService,
  ) {
    this.maxIntroDuration = this.config.get<number>('INTRO_MAX_DURATION_SECONDS') || 10;
    this.maxOutroDuration = this.config.get<number>('OUTRO_MAX_DURATION_SECONDS') || 10;
    this.tempDir = this.config.get<string>('TEMP_DIR') || path.join(process.cwd(), 'tmp');

    this.logger.log('Intro/Outro service initialized');
  }

  /**
   * Get all public templates by type
   */
  async getPublicTemplates(type: TemplateType): Promise<VideoTemplate[]> {
    return this.db.drizzle
      .select()
      .from(videoTemplates)
      .where(and(eq(videoTemplates.type, type), eq(videoTemplates.isPublic, true)))
      .orderBy(videoTemplates.name);
  }

  /**
   * Get template by ID
   */
  async getTemplateById(id: string): Promise<VideoTemplate> {
    const [template] = await this.db.drizzle
      .select()
      .from(videoTemplates)
      .where(eq(videoTemplates.id, id));

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    return template;
  }

  /**
   * Get templates by category
   */
  async getTemplatesByCategory(type: TemplateType, category: string): Promise<VideoTemplate[]> {
    return this.db.drizzle
      .select()
      .from(videoTemplates)
      .where(
        and(
          eq(videoTemplates.type, type),
          eq(videoTemplates.category, category),
          eq(videoTemplates.isPublic, true),
        ),
      );
  }

  /**
   * Upload custom template
   */
  async uploadCustomTemplate(
    userId: string,
    name: string,
    type: TemplateType,
    file: { buffer: Buffer; mimetype: string; originalname: string },
    category?: string,
  ): Promise<VideoTemplate> {
    // Generate storage path
    const extension = file.originalname.split('.').pop() || 'mp4';
    const storagePath = `templates/${userId}/${type}/${Date.now()}.${extension}`;

    // Upload to storage
    await this.storageService.uploadBuffer(file.buffer, storagePath, file.mimetype);

    // Get video duration (if ffprobe available)
    const duration = await this.getVideoDuration(file.buffer);

    // Type assertion for Drizzle insert compatibility with optional columns
    const newTemplate = {
      name,
      type,
      filePath: storagePath,
      category,
      isPublic: false,
      createdBy: userId,
      ...(duration !== undefined && { duration }),
    } as NewVideoTemplate;

    const [template] = await this.db.drizzle.insert(videoTemplates).values(newTemplate).returning();

    this.logger.log(`Custom template created: ${template.id}`);
    return template;
  }

  /**
   * Delete a template
   */
  async deleteTemplate(id: string, userId: string): Promise<void> {
    const template = await this.getTemplateById(id);

    // Only allow deletion of user's own templates
    if (template.createdBy !== userId) {
      throw new NotFoundException('Template not found');
    }

    // Delete from storage
    try {
      await this.storageService.deleteFile(template.filePath);
    } catch (error: any) {
      this.logger.warn(`Failed to delete template file: ${error.message}`);
    }

    await this.db.drizzle.delete(videoTemplates).where(eq(videoTemplates.id, id));
  }

  /**
   * Compose video with intro and outro
   * Uses FFmpeg concat filter
   */
  async composeVideo(options: CompositionOptions): Promise<CompositionResult> {
    const { intro, main, outro, outputPath } = options;
    const segments: string[] = [];
    let totalDuration = main.duration;

    this.logger.log(`Composing video: intro=${!!intro}, outro=${!!outro}`);

    try {
      // Prepare intro
      if (intro?.enabled) {
        const introPath = await this.resolveTemplatePath(intro);
        if (introPath) {
          segments.push(introPath);
          totalDuration += intro.duration;
        }
      }

      // Main video
      segments.push(main.videoPath);

      // Prepare outro
      if (outro?.enabled) {
        const outroPath = await this.resolveTemplatePath(outro);
        if (outroPath) {
          segments.push(outroPath);
          totalDuration += outro.duration;
        }
      }

      // If only main video, just copy
      if (segments.length === 1) {
        if (fs.existsSync(main.videoPath)) {
          fs.copyFileSync(main.videoPath, outputPath);
        }
        return { outputPath, totalDuration };
      }

      // Create concat file
      const concatFile = path.join(this.tempDir, `concat_${Date.now()}.txt`);
      const concatContent = segments.map((s) => `file '${s}'`).join('\n');
      fs.writeFileSync(concatFile, concatContent);

      // Run FFmpeg concat
      const ffmpegCmd = `ffmpeg -y -f concat -safe 0 -i "${concatFile}" -c copy "${outputPath}"`;
      await execPromise(ffmpegCmd);

      // Cleanup concat file
      fs.unlinkSync(concatFile);

      this.logger.log(`Video composed: ${outputPath} (${totalDuration}s)`);
      return { outputPath, totalDuration };
    } catch (error: any) {
      this.logger.error(`Video composition failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Compose with transitions (crossfade)
   */
  async composeWithTransitions(options: CompositionOptions): Promise<CompositionResult> {
    const { intro, main, outro, outputPath } = options;
    const inputs: string[] = [];
    const filterParts: string[] = [];
    let inputIndex = 0;
    let totalDuration = main.duration;

    this.logger.log(`Composing video with transitions`);

    try {
      // Prepare intro
      if (intro?.enabled) {
        const introPath = await this.resolveTemplatePath(intro);
        if (introPath) {
          inputs.push(`-i "${introPath}"`);
          totalDuration += intro.duration;
          inputIndex++;
        }
      }

      // Main video
      inputs.push(`-i "${main.videoPath}"`);
      const mainIndex = inputIndex;
      inputIndex++;

      // Prepare outro
      if (outro?.enabled) {
        const outroPath = await this.resolveTemplatePath(outro);
        if (outroPath) {
          inputs.push(`-i "${outroPath}"`);
          totalDuration += outro.duration;
        }
      }

      // Simple case: no intro/outro
      if (inputs.length === 1) {
        if (fs.existsSync(main.videoPath)) {
          fs.copyFileSync(main.videoPath, outputPath);
        }
        return { outputPath, totalDuration };
      }

      // Build filter complex for transitions
      const transitionDuration = 0.5; // Half second crossfade
      let currentStream = '[0:v]';
      let currentAudio = '[0:a]';

      for (let i = 1; i < inputs.length; i++) {
        const nextVideo = `[${i}:v]`;
        const nextAudio = `[${i}:a]`;
        const outVideo = i === inputs.length - 1 ? '[outv]' : `[v${i}]`;
        const outAudio = i === inputs.length - 1 ? '[outa]' : `[a${i}]`;

        filterParts.push(
          `${currentStream}${nextVideo}xfade=transition=fade:duration=${transitionDuration}:offset=${totalDuration - transitionDuration * i}${outVideo}`,
        );
        filterParts.push(`${currentAudio}${nextAudio}acrossfade=d=${transitionDuration}${outAudio}`);

        currentStream = outVideo;
        currentAudio = outAudio;
      }

      const filterComplex = filterParts.join(';');
      const ffmpegCmd = `ffmpeg -y ${inputs.join(' ')} -filter_complex "${filterComplex}" -map "[outv]" -map "[outa]" "${outputPath}"`;

      await execPromise(ffmpegCmd);

      this.logger.log(`Video composed with transitions: ${outputPath}`);
      return { outputPath, totalDuration };
    } catch (error: any) {
      this.logger.error(`Video composition with transitions failed: ${error.message}`);
      // Fallback to simple concat
      return this.composeVideo(options);
    }
  }

  /**
   * Resolve template path from settings
   */
  private async resolveTemplatePath(settings: IntroOutroSettings): Promise<string | null> {
    if (settings.customVideoPath) {
      // Download from storage if needed
      if (settings.customVideoPath.startsWith('http')) {
        return settings.customVideoPath;
      }
      return settings.customVideoPath;
    }

    if (settings.templateId) {
      const template = await this.getTemplateById(settings.templateId);
      // Get signed URL for the template
      return await this.storageService.getSignedUrl(template.filePath);
    }

    return null;
  }

  /**
   * Get video duration using ffprobe
   */
  private async getVideoDuration(buffer: Buffer): Promise<number | undefined> {
    try {
      const tempPath = path.join(this.tempDir, `probe_${Date.now()}.mp4`);
      fs.writeFileSync(tempPath, buffer);

      const { stdout } = await execPromise(
        `ffprobe -v quiet -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${tempPath}"`,
      );

      fs.unlinkSync(tempPath);
      return parseFloat(stdout.trim());
    } catch {
      return undefined;
    }
  }
}
