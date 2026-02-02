import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { musicCatalog, type MusicTrack } from './music.catalog';

@Injectable()
export class MusicService {
  private readonly logger = new Logger(MusicService.name);
  private readonly tracks: MusicTrack[];

  constructor(private readonly config: ConfigService) {
    const rawCatalog = this.config.get<string>('MUSIC_CATALOG_JSON') || '';
    if (rawCatalog.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawCatalog) as MusicTrack[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.tracks = parsed;
          this.logger.log(`Loaded ${parsed.length} music tracks from env catalog`);
          return;
        }
      } catch (error) {
        this.logger.warn('Failed to parse MUSIC_CATALOG_JSON, using default catalog');
      }
    }

    this.tracks = musicCatalog;
  }

  getTracks(): MusicTrack[] {
    return this.tracks;
  }

  getTrackById(id: string): MusicTrack | undefined {
    return this.tracks.find((track) => track.id === id);
  }
}
