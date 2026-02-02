import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface FFmpegInput {
  images: Array<{ url: string; duration?: number }>;
  audio?: string;
  subtitles?: string;
  avatar?: {
    videoPath: string;
    position: 'left' | 'right';
    scale: number;
  };
}

export interface FFmpegOptions {
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  codec?: string;
  audioCodec?: string;
  videoBitrate?: string;
  audioBitrate?: string;
}

export interface FFmpegResult {
  videoPath: string;
  duration: number;
  width: number;
  height: number;
  format: string;
}

@Injectable()
export class FFmpegService {
  private readonly logger = new Logger(FFmpegService.name);
  private readonly tmpDir: string;

  constructor(private readonly config: ConfigService) {
    this.tmpDir = path.join(process.cwd(), 'tmp', 'videos');
    fs.mkdirSync(this.tmpDir, { recursive: true });
  }

  async generateVideo(input: FFmpegInput, options: FFmpegOptions): Promise<FFmpegResult> {
    this.logger.log(`Generating FFmpeg video: ${options.width}x${options.height} @ ${options.fps}fps, ${options.duration}s`);

    const outputDir = path.dirname(options.outputPath);
    await fs.promises.mkdir(outputDir, { recursive: true });

    const imageUrls = (input.images || [])
      .map((img: any) => {
        if (typeof img === 'string') return img;
        if (typeof img === 'object' && img?.url) return img.url;
        return '';
      })
      .filter((url: string) => url.length > 0);

    if (imageUrls.length === 0) {
      throw new Error('FFmpeg render failed: no input images provided');
    }

    const downloadedImages: string[] = [];
    for (let i = 0; i < imageUrls.length; i += 1) {
      const filePath = await this.downloadImage(imageUrls[i], i);
      downloadedImages.push(filePath);
    }

    const args = this.buildFFmpegArgs(input, options);

    try {
      const startTime = Date.now();
      await this.executeFFmpeg(args);
      const renderTime = Date.now() - startTime;
      this.logger.log(`FFmpeg render complete in ${renderTime}ms: ${options.outputPath}`);

      return {
        videoPath: options.outputPath,
        duration: options.duration,
        width: options.width,
        height: options.height,
        format: 'mp4',
      };
    } catch (error) {
      this.logger.error('FFmpeg render failed:', error);
      throw error;
    } finally {
      await this.cleanupTempFiles(downloadedImages);
    }
  }

  private buildFFmpegArgs(input: FFmpegInput, options: FFmpegOptions): string[] {
    const args: string[] = [];

    // Simple implementation: concatenate images
    args.push('-framerate', '1/5');
    args.push('-i', path.join(this.tmpDir, 'img_%d.jpg'));
    args.push('-c:v', 'libx264');
    args.push('-preset', 'medium');
    args.push('-crf', '23');
    args.push('-pix_fmt', 'yuv420p');
    args.push('-r', String(options.fps));
    args.push('-t', String(options.duration));
    args.push('-y', options.outputPath);

    return args;
  }

  private async executeFFmpeg(args: string[]): Promise<void> {
    this.logger.debug(`Executing: ffmpeg ${args.join(' ')}`);

    const { stdout, stderr } = await execFileAsync('ffmpeg', args);

    if (stderr && !stderr.includes('')) {
      this.logger.debug(`FFmpeg stderr: ${stderr}`);
    }
  }

  async downloadImage(url: string, index: number): Promise<string> {
    const outputPath = path.join(this.tmpDir, `img_${index}.jpg`);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to download: ${url}`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      await fs.promises.writeFile(outputPath, buffer);

      return outputPath;
    } catch (error) {
      this.logger.error(`Failed to download image ${url}:`, error);
      throw error;
    }
  }

  async cleanupTempFiles(files: string[]): Promise<void> {
    for (const file of files) {
      try {
        await fs.promises.unlink(file);
      } catch (error) {
        this.logger.warn(`Failed to cleanup ${file}:`, error);
      }
    }
  }
}
