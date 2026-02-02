import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TTSService } from './tts.service';
import { MusicService } from './music.service';
import { ReplicateService, type ReplicateModel } from './replicate.service';
import { ReplicateRunDto } from './dto/replicate-run.dto';

@ApiTags('ai')
@Controller('ai')
export class AIController {
  constructor(
    private readonly tts: TTSService,
    private readonly music: MusicService,
    private readonly replicate: ReplicateService
  ) {}

  @Get('voices')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List available ElevenLabs voices' })
  @ApiResponse({ status: 200, description: 'List of voices' })
  async getVoices(@Query('usable') usable?: string) {
    const onlyUsable = usable === '1' || usable === 'true';
    const voices = await this.tts.getVoices({ onlyUsable });
    return { data: voices };
  }

  @Get('music')
  @ApiOperation({ summary: 'List available background music tracks' })
  @ApiResponse({ status: 200, description: 'List of music tracks' })
  async getMusic() {
    const tracks = this.music.getTracks();
    return { data: tracks };
  }

  @Get('voices/extended')
  @ApiOperation({ summary: 'Get extended voice options by language and gender' })
  @ApiResponse({ status: 200, description: 'Extended voice configuration' })
  getExtendedVoices(
    @Query('language') language: 'nl' | 'fr' | 'en' = 'nl',
    @Query('gender') gender?: 'male' | 'female'
  ) {
    let voices = this.tts.getAvailableVoices(language);

    if (gender) {
      voices = this.tts.getVoicesByGender(language, gender);
    }

    return {
      language,
      gender,
      total: voices.length,
      voices: voices.map((v) => ({
        id: v.voiceId,
        name: v.name,
        gender: v.gender,
        description: v.description,
        previewUrl: v.previewUrl,
      })),
    };
  }

  @Get('voices/default')
  @ApiOperation({ summary: 'Get default voice for each language' })
  @ApiResponse({ status: 200, description: 'Default voices' })
  getDefaultVoices() {
    const languages: ('nl' | 'fr' | 'en')[] = ['nl', 'fr', 'en'];
    const defaults = {};

    for (const lang of languages) {
      defaults[lang] = this.tts.getDefaultVoiceForLanguage(lang);
    }

    return defaults;
  }

  @Post('replicate/run')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Run a Replicate model (authenticated)' })
  @ApiResponse({ status: 200, description: 'Replicate output' })
  async runReplicate(@Body() dto: ReplicateRunDto) {
    const output = await this.replicate.run(dto.model as ReplicateModel, dto.input);
    return { data: output };
  }
}
