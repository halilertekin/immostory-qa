import {
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsString,
  IsIn,
  IsNumber,
  ValidateNested,
  IsBoolean,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  VideoLanguage,
  VideoStyle,
  VideoOrientation,
  VideoResolution,
  CameraEffect,
  EffectsMode,
  AvatarProvider,
  AvatarPosition,
  AvatarBackgroundType,
  LogoPosition,
  TransitionType,
} from '@dakdak/shared';

// =============================================================================
// Video Settings DTO
// =============================================================================

export class VideoSettingsDto {
  @ApiPropertyOptional({
    description: 'Video orientation',
    enum: ['landscape', 'portrait', 'square'],
    default: 'landscape',
  })
  @IsOptional()
  @IsEnum(VideoOrientation)
  orientation?: 'landscape' | 'portrait' | 'square';

  @ApiPropertyOptional({
    description: 'Video resolution',
    enum: ['720p', '1080p', '4k'],
    default: '1080p',
  })
  @IsOptional()
  @IsEnum(VideoResolution)
  resolution?: '720p' | '1080p' | '4k';

  @ApiPropertyOptional({ description: 'Frames per second', enum: [24, 30, 60], default: 30 })
  @IsOptional()
  @IsIn([24, 30, 60])
  fps?: 24 | 30 | 60;
}

// =============================================================================
// Audio Settings DTO
// =============================================================================

export class AudioSettingsDto {
  @ApiPropertyOptional({ description: 'Background music track ID' })
  @IsOptional()
  @IsString()
  musicId?: string;

  @ApiPropertyOptional({ description: 'Music volume (0-1)', minimum: 0, maximum: 1, default: 0.3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  musicVolume?: number;

  @ApiPropertyOptional({ description: 'Voice volume (0-1)', minimum: 0, maximum: 1, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  voiceVolume?: number;

  @ApiPropertyOptional({ description: 'Fade in duration in seconds', default: 0.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  fadeInSeconds?: number;

  @ApiPropertyOptional({ description: 'Fade out duration in seconds', default: 0.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5)
  fadeOutSeconds?: number;

  @ApiPropertyOptional({ description: 'Custom background audio URL' })
  @IsOptional()
  @IsString()
  backgroundAudioUrl?: string;
}

// =============================================================================
// Camera Effects DTO
// =============================================================================

export class PerImageEffectDto {
  @ApiProperty({ description: 'Image index' })
  @IsInt()
  @Min(0)
  imageIndex: number;

  @ApiProperty({ description: 'Camera effect for this image', enum: CameraEffect })
  @IsEnum(CameraEffect)
  effect: CameraEffect;
}

export class EffectsSettingsDto {
  @ApiPropertyOptional({
    description: 'Default camera effect for all images',
    enum: CameraEffect,
    default: 'none',
  })
  @IsOptional()
  @IsEnum(CameraEffect)
  defaultEffect?: CameraEffect;

  @ApiPropertyOptional({
    description: 'Effects mode: ai_motion, render, or both',
    enum: ['ai_motion', 'render', 'both'],
    default: 'render',
  })
  @IsOptional()
  @IsEnum(EffectsMode)
  effectsMode?: 'ai_motion' | 'render' | 'both';

  @ApiPropertyOptional({ description: 'Per-image effect overrides', type: [PerImageEffectDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerImageEffectDto)
  perImageEffects?: PerImageEffectDto[];

  @ApiPropertyOptional({ description: 'Custom AI motion prompt' })
  @IsOptional()
  @IsString()
  aiMotionPrompt?: string;
}

// =============================================================================
// Intro/Outro Settings DTO
// =============================================================================

export class IntroOutroSettingsDto {
  @ApiPropertyOptional({ description: 'Enable intro/outro', default: false })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ description: 'Template ID to use' })
  @IsOptional()
  @IsString()
  templateId?: string;

  @ApiPropertyOptional({ description: 'Custom video file path' })
  @IsOptional()
  @IsString()
  customVideoPath?: string;

  @ApiPropertyOptional({ description: 'Duration in seconds', default: 3 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  duration?: number;

  @ApiPropertyOptional({
    description: 'Transition type',
    enum: ['fade', 'slide', 'zoom', 'none'],
    default: 'fade',
  })
  @IsOptional()
  @IsEnum(TransitionType)
  transition?: 'fade' | 'slide' | 'zoom' | 'none';
}

// =============================================================================
// Brand Settings DTO
// =============================================================================

export class BrandSettingsDto {
  @ApiPropertyOptional({ description: 'Enable logo overlay', default: false })
  @IsOptional()
  @IsBoolean()
  logoEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Logo file path (from brand assets)' })
  @IsOptional()
  @IsString()
  logoPath?: string;

  @ApiPropertyOptional({
    description: 'Logo position',
    enum: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'],
    default: 'bottom-right',
  })
  @IsOptional()
  @IsEnum(LogoPosition)
  logoPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

  @ApiPropertyOptional({ description: 'Logo opacity (0-1)', default: 0.8 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  logoOpacity?: number;

  @ApiPropertyOptional({ description: 'Logo scale (0.1-1)', default: 0.15 })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(1)
  logoScale?: number;

  @ApiPropertyOptional({ description: 'Enable watermark', default: false })
  @IsOptional()
  @IsBoolean()
  watermarkEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Watermark file path' })
  @IsOptional()
  @IsString()
  watermarkPath?: string;

  @ApiPropertyOptional({ description: 'Watermark opacity (0-1)', default: 0.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  watermarkOpacity?: number;

  @ApiPropertyOptional({ description: 'Show brand in intro', default: true })
  @IsOptional()
  @IsBoolean()
  showInIntro?: boolean;

  @ApiPropertyOptional({ description: 'Show brand in outro', default: true })
  @IsOptional()
  @IsBoolean()
  showInOutro?: boolean;

  @ApiPropertyOptional({ description: 'Show brand in content', default: true })
  @IsOptional()
  @IsBoolean()
  showInContent?: boolean;
}

// =============================================================================
// Enhanced Avatar Config DTO
// =============================================================================

export class EnhancedAvatarConfigDto {
  @ApiPropertyOptional({ description: 'Enable avatar narrator', default: false })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: 'Avatar provider',
    enum: ['heygen', 'higgsfield', 'falai', 'klingai', 'replicate'],
    default: 'higgsfield',
  })
  @IsOptional()
  @IsEnum(AvatarProvider)
  provider?: 'heygen' | 'higgsfield' | 'falai' | 'klingai' | 'replicate';

  @ApiPropertyOptional({ description: 'Preset avatar ID' })
  @IsOptional()
  @IsString()
  avatarId?: string;

  @ApiPropertyOptional({ description: 'Custom avatar image (base64 or URL)' })
  @IsOptional()
  @IsString()
  customAvatarImage?: string;

  @ApiPropertyOptional({
    description: 'Avatar position',
    enum: ['left', 'right', 'center', 'fullscreen'],
    default: 'right',
  })
  @IsOptional()
  @IsEnum(AvatarPosition)
  position?: 'left' | 'right' | 'center' | 'fullscreen';

  @ApiPropertyOptional({ description: 'Avatar scale (0.3-1)', default: 0.7 })
  @IsOptional()
  @IsNumber()
  @Min(0.3)
  @Max(1)
  scale?: number;

  @ApiPropertyOptional({
    description: 'Avatar background type',
    enum: ['transparent', 'blur', 'brand', 'custom'],
    default: 'transparent',
  })
  @IsOptional()
  @IsEnum(AvatarBackgroundType)
  backgroundType?: 'transparent' | 'blur' | 'brand' | 'custom';

  @ApiPropertyOptional({ description: 'Custom background path' })
  @IsOptional()
  @IsString()
  backgroundPath?: string;

  @ApiPropertyOptional({ description: 'HeyGen voice ID (only for HeyGen provider)' })
  @IsOptional()
  @IsString()
  voiceId?: string;
}

// Legacy DTO for backward compatibility
export class AvatarConfigDto {
  @ApiPropertyOptional({ description: 'Enable avatar narrator' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description: 'Avatar provider (legacy)',
    enum: ['heygen', 'higgsfield', 'falai', 'klingai', 'replicate'],
    default: 'higgsfield',
  })
  @IsOptional()
  @IsEnum(AvatarProvider)
  provider?: 'heygen' | 'higgsfield' | 'falai' | 'klingai' | 'replicate';

  @ApiPropertyOptional({ description: 'Preset avatar ID' })
  @IsOptional()
  @IsString()
  avatarId?: string;

  @ApiPropertyOptional({ description: 'Custom avatar image (base64 or URL)' })
  @IsOptional()
  @IsString()
  customAvatarImage?: string;

  @ApiPropertyOptional({
    enum: ['left', 'right'],
    description: 'Avatar position on screen',
    default: 'right',
  })
  @IsOptional()
  @IsEnum(['left', 'right'])
  position?: 'left' | 'right';

  @ApiPropertyOptional({
    description: 'Avatar scale (0.5-1.0)',
    minimum: 0.5,
    maximum: 1.0,
    default: 0.7,
  })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(1.0)
  scale?: number;
}

export class ApproveJobDto {
  // =============================================================================
  // Basic Settings (Legacy + Required)
  // =============================================================================

  @ApiProperty({
    description: 'Video language',
    enum: ['nl', 'fr', 'en'],
    default: 'nl',
    required: false,
  })
  @IsOptional()
  @IsEnum(VideoLanguage)
  language?: 'nl' | 'fr' | 'en';

  @ApiProperty({
    description: 'Video style',
    enum: ['modern', 'classic', 'luxury', 'minimalist', 'dynamic'],
    default: 'modern',
    required: false,
  })
  @IsOptional()
  @IsEnum(VideoStyle)
  style?: string;

  @ApiProperty({
    description: 'Video duration in seconds',
    minimum: 30,
    maximum: 120,
    default: 45,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(120)
  duration?: number;

  @ApiProperty({
    description: 'ElevenLabs voice ID (optional, defaults to language voice)',
    required: false,
  })
  @IsOptional()
  @IsString()
  voiceId?: string;

  @ApiProperty({
    description: 'Rendering engine',
    enum: ['ffmpeg', 'remotion'],
    default: 'ffmpeg',
    required: false,
  })
  @IsOptional()
  @IsIn(['ffmpeg', 'remotion'])
  renderEngine?: 'ffmpeg' | 'remotion';

  // =============================================================================
  // Legacy Audio Settings (for backward compatibility)
  // =============================================================================

  @ApiProperty({
    description: 'Background music track id (optional)',
    required: false,
  })
  @IsOptional()
  @IsString()
  musicId?: string;

  @ApiProperty({
    description: 'Background music volume (0.0 - 1.0)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  musicVolume?: number;

  // =============================================================================
  // NEW: Video Settings
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Video settings (orientation, resolution, fps)',
    type: VideoSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => VideoSettingsDto)
  videoSettings?: VideoSettingsDto;

  // =============================================================================
  // NEW: Audio Settings (Extended)
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Extended audio settings',
    type: AudioSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AudioSettingsDto)
  audioSettings?: AudioSettingsDto;

  // =============================================================================
  // NEW: Camera Effects Settings
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Camera effects settings',
    type: EffectsSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => EffectsSettingsDto)
  effectsSettings?: EffectsSettingsDto;

  // =============================================================================
  // NEW: Intro Settings
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Intro video settings',
    type: IntroOutroSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => IntroOutroSettingsDto)
  introSettings?: IntroOutroSettingsDto;

  // =============================================================================
  // NEW: Outro Settings
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Outro video settings',
    type: IntroOutroSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => IntroOutroSettingsDto)
  outroSettings?: IntroOutroSettingsDto;

  // =============================================================================
  // NEW: Brand Settings
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Brand settings (logo, watermark)',
    type: BrandSettingsDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BrandSettingsDto)
  brandSettings?: BrandSettingsDto;

  // =============================================================================
  // Legacy Avatar Configuration (for backward compatibility)
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Avatar configuration (legacy)',
    type: AvatarConfigDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvatarConfigDto)
  avatar?: AvatarConfigDto;

  // =============================================================================
  // NEW: Enhanced Avatar Configuration
  // =============================================================================

  @ApiPropertyOptional({
    description: 'Enhanced avatar configuration with multi-provider support',
    type: EnhancedAvatarConfigDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => EnhancedAvatarConfigDto)
  avatarConfig?: EnhancedAvatarConfigDto;
}
