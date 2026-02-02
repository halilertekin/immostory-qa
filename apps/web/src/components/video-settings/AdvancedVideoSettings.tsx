'use client';

import { useState } from 'react';
import { VideoSettingsPanel } from './VideoSettingsPanel';
import type {
  VideoOrientation,
  VideoResolution,
  CameraEffect,
  EffectsMode,
  TransitionType,
  LogoPosition,
  AvatarProvider,
  AvatarPosition,
  AvatarBackgroundType,
} from '@dakdak/shared';

export interface AdvancedSettings {
  videoSettings: {
    orientation: VideoOrientation;
    resolution: VideoResolution;
    fps: 24 | 30 | 60;
  };
  audioSettings: {
    musicId?: string;
    musicVolume: number;
    voiceVolume: number;
    fadeInSeconds: number;
    fadeOutSeconds: number;
  };
  effectsSettings: {
    defaultEffect: CameraEffect;
    effectsMode: EffectsMode;
  };
  introSettings: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration: number;
    transition: TransitionType;
  };
  outroSettings: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration: number;
    transition: TransitionType;
  };
  brandSettings: {
    logoEnabled: boolean;
    logoPath?: string;
    logoPosition: LogoPosition;
    logoOpacity: number;
    logoScale: number;
    watermarkEnabled: boolean;
    watermarkPath?: string;
    watermarkOpacity: number;
    showInIntro: boolean;
    showInOutro: boolean;
    showInContent: boolean;
  };
  avatarConfig: {
    enabled: boolean;
    provider: AvatarProvider;
    avatarId?: string;
    customAvatarImage?: string;
    voiceId?: string;
    position: AvatarPosition;
    scale: number;
    backgroundType: AvatarBackgroundType;
  };
}

interface AdvancedVideoSettingsProps {
  settings: AdvancedSettings;
  onChange: (settings: AdvancedSettings) => void;
  brandAssets?: { id: string; name: string; type: string; url: string }[];
  onBrandAssetsChange?: (assets: { id: string; name: string; type: string; url: string }[]) => void;
  templates?: { id: string; name: string; type: string; thumbnailUrl?: string }[];
  disabled?: boolean;
}

export const defaultAdvancedSettings: AdvancedSettings = {
  videoSettings: {
    orientation: 'landscape',
    resolution: '1080p',
    fps: 30,
  },
  audioSettings: {
    musicVolume: 0.2,
    voiceVolume: 1,
    fadeInSeconds: 1,
    fadeOutSeconds: 1,
  },
  effectsSettings: {
    defaultEffect: 'zoom_in',
    effectsMode: 'render',
  },
  introSettings: {
    enabled: false,
    duration: 3,
    transition: 'fade',
  },
  outroSettings: {
    enabled: false,
    duration: 3,
    transition: 'fade',
  },
  brandSettings: {
    logoEnabled: false,
    logoPosition: 'bottom-right',
    logoOpacity: 1,
    logoScale: 0.15,
    watermarkEnabled: false,
    watermarkOpacity: 0.5,
    showInIntro: true,
    showInOutro: true,
    showInContent: true,
  },
  avatarConfig: {
    enabled: false,
    provider: 'heygen',
    avatarId: 'Abigail_expressive_2024112501', // HeyGen default avatar
    customAvatarImage: '',
    voiceId: 'cef3bc4e0a84424cafcde6f2cf466c97', // Ivy - English (Female)
    position: 'right',
    scale: 0.7,
    backgroundType: 'transparent',
  },
};

export function AdvancedVideoSettings({
  settings,
  onChange,
  brandAssets = [],
  onBrandAssetsChange,
  templates = [],
  disabled = false,
}: AdvancedVideoSettingsProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--background)] transition-colors"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-[var(--foreground)]">
          <span>⚙️</span>
          Advanced Video Settings
        </span>
        <svg
          className={`w-5 h-5 text-[var(--text-secondary)] transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isExpanded && (
        <div className="mt-4">
          <VideoSettingsPanel
            videoSettings={settings.videoSettings}
            audioSettings={settings.audioSettings}
            effectsSettings={settings.effectsSettings}
            introSettings={settings.introSettings}
            outroSettings={settings.outroSettings}
            brandSettings={settings.brandSettings}
            avatarConfig={settings.avatarConfig}
            onVideoSettingsChange={(videoSettings) => onChange({ ...settings, videoSettings })}
            onAudioSettingsChange={(audioSettings) => onChange({ ...settings, audioSettings })}
            onEffectsSettingsChange={(effectsSettings) => onChange({ ...settings, effectsSettings })}
            onIntroSettingsChange={(introSettings) => onChange({ ...settings, introSettings })}
            onOutroSettingsChange={(outroSettings) => onChange({ ...settings, outroSettings })}
            onBrandSettingsChange={(brandSettings) => onChange({ ...settings, brandSettings })}
            onAvatarConfigChange={(avatarConfig) => onChange({ ...settings, avatarConfig })}
            brandAssets={brandAssets}
            onBrandAssetsChange={onBrandAssetsChange}
            templates={templates}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}
