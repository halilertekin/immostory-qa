'use client';

import { useState } from 'react';
import { OrientationSelector } from './OrientationSelector';
import { ResolutionSelector } from './ResolutionSelector';
import { CameraEffectSelector } from './CameraEffectSelector';
import { AudioMixer } from './AudioMixer';
import { IntroOutroConfig } from './IntroOutroConfig';
import { BrandSettingsPanel } from './BrandSettingsPanel';
import {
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

interface VideoSettings {
  orientation: VideoOrientation;
  resolution: VideoResolution;
  fps: 24 | 30 | 60;
}

interface AudioSettings {
  musicId?: string;
  musicVolume: number;
  voiceVolume: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
}

interface EffectsSettings {
  defaultEffect: CameraEffect;
  effectsMode: EffectsMode;
}

interface IntroOutroSettings {
  enabled: boolean;
  templateId?: string;
  customVideoPath?: string;
  duration: number;
  transition: TransitionType;
}

interface BrandSettings {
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
}

interface AvatarConfig {
  enabled: boolean;
  provider: AvatarProvider;
  avatarId?: string;
  customAvatarImage?: string;
  voiceId?: string;
  position: AvatarPosition;
  scale: number;
  backgroundType: AvatarBackgroundType;
}

// HeyGen preset avatars
const HEYGEN_AVATARS = [
  { id: 'Abigail_expressive_2024112501', name: 'Abigail (Upper Body)', gender: 'female' },
  { id: 'Abigail_standing_office_front', name: 'Abigail Office Front', gender: 'female' },
  { id: 'Abigail_standing_office_side', name: 'Abigail Office Side', gender: 'female' },
  { id: 'Andrew_expressive_2024112501', name: 'Andrew (Upper Body)', gender: 'male' },
  { id: 'Kristin_expressive_2024112501', name: 'Kristin (Upper Body)', gender: 'female' },
];

// HeyGen preset voices
const HEYGEN_VOICES = [
  { id: 'f38a635bee7a4d1f9b0a654a31d050d2', name: 'Chill Brian', language: 'English', gender: 'male' },
  { id: 'cef3bc4e0a84424cafcde6f2cf466c97', name: 'Ivy', language: 'English', gender: 'female' },
  { id: 'f8c69e517f424cafaecde32dde57096b', name: 'Allison', language: 'English', gender: 'female' },
];

export interface VideoSettingsPanelProps {
  videoSettings: VideoSettings;
  audioSettings: AudioSettings;
  effectsSettings: EffectsSettings;
  introSettings: IntroOutroSettings;
  outroSettings: IntroOutroSettings;
  brandSettings: BrandSettings;
  avatarConfig: AvatarConfig;
  onVideoSettingsChange: (settings: VideoSettings) => void;
  onAudioSettingsChange: (settings: AudioSettings) => void;
  onEffectsSettingsChange: (settings: EffectsSettings) => void;
  onIntroSettingsChange: (settings: IntroOutroSettings) => void;
  onOutroSettingsChange: (settings: IntroOutroSettings) => void;
  onBrandSettingsChange: (settings: BrandSettings) => void;
  onAvatarConfigChange: (config: AvatarConfig) => void;
  brandAssets?: { id: string; name: string; type: string; url: string }[];
  onBrandAssetsChange?: (assets: { id: string; name: string; type: string; url: string }[]) => void;
  templates?: { id: string; name: string; type: string; thumbnailUrl?: string }[];
  disabled?: boolean;
}

type TabId = 'basic' | 'effects' | 'intro-outro' | 'brand' | 'avatar';

const tabs: { id: TabId; label: string; icon: string }[] = [
  { id: 'basic', label: 'Basic', icon: '⚙️' },
  { id: 'effects', label: 'Effects', icon: '🎬' },
  { id: 'intro-outro', label: 'Intro/Outro', icon: '🎥' },
  { id: 'brand', label: 'Brand', icon: '🏷️' },
  { id: 'avatar', label: 'Avatar', icon: '👤' },
];

export function VideoSettingsPanel({
  videoSettings,
  audioSettings,
  effectsSettings,
  introSettings,
  outroSettings,
  brandSettings,
  avatarConfig,
  onVideoSettingsChange,
  onAudioSettingsChange,
  onEffectsSettingsChange,
  onIntroSettingsChange,
  onOutroSettingsChange,
  onBrandSettingsChange,
  onAvatarConfigChange,
  brandAssets = [],
  onBrandAssetsChange,
  templates = [],
  disabled = false,
}: VideoSettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>('basic');

  const introTemplates = templates.filter((t) => t.type === 'intro');
  const outroTemplates = templates.filter((t) => t.type === 'outro');

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      {/* Tabs */}
      <div className="flex border-b border-gray-200 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`
              flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-all
              ${activeTab === tab.id
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }
            `}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="p-6">
        {/* Basic Tab */}
        {activeTab === 'basic' && (
          <div className="space-y-6">
            <OrientationSelector
              value={videoSettings.orientation}
              onChange={(orientation) => onVideoSettingsChange({ ...videoSettings, orientation })}
              disabled={disabled}
            />

            <ResolutionSelector
              value={videoSettings.resolution}
              onChange={(resolution) => onVideoSettingsChange({ ...videoSettings, resolution })}
              disabled={disabled}
            />

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Frame Rate (FPS)</label>
              <div className="flex gap-3">
                {([24, 30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onVideoSettingsChange({ ...videoSettings, fps })}
                    disabled={disabled}
                    className={`
                      px-4 py-2 rounded-lg border-2 transition-all text-sm font-medium
                      ${videoSettings.fps === fps
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 hover:border-gray-300 text-gray-600'
                      }
                    `}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>

            <AudioMixer
              musicVolume={audioSettings.musicVolume}
              voiceVolume={audioSettings.voiceVolume}
              fadeInSeconds={audioSettings.fadeInSeconds}
              fadeOutSeconds={audioSettings.fadeOutSeconds}
              onMusicVolumeChange={(v) => onAudioSettingsChange({ ...audioSettings, musicVolume: v })}
              onVoiceVolumeChange={(v) => onAudioSettingsChange({ ...audioSettings, voiceVolume: v })}
              onFadeInChange={(v) => onAudioSettingsChange({ ...audioSettings, fadeInSeconds: v })}
              onFadeOutChange={(v) => onAudioSettingsChange({ ...audioSettings, fadeOutSeconds: v })}
              disabled={disabled}
            />
          </div>
        )}

        {/* Effects Tab */}
        {activeTab === 'effects' && (
          <div className="space-y-6">
            <CameraEffectSelector
              value={effectsSettings.defaultEffect}
              onChange={(effect) => onEffectsSettingsChange({ ...effectsSettings, defaultEffect: effect })}
              disabled={disabled}
            />

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Effects Mode</label>
              <div className="flex gap-3">
                {(['render', 'ai_motion', 'both'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onEffectsSettingsChange({ ...effectsSettings, effectsMode: mode })}
                    disabled={disabled}
                    className={`
                      px-4 py-2 rounded-lg border-2 transition-all text-sm
                      ${effectsSettings.effectsMode === mode
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 hover:border-gray-300 text-gray-600'
                      }
                    `}
                  >
                    {mode === 'render' && '🎞️ Ken Burns (Fast)'}
                    {mode === 'ai_motion' && '🤖 AI Motion (Slow)'}
                    {mode === 'both' && '⚡ Both (Best Quality)'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Intro/Outro Tab */}
        {activeTab === 'intro-outro' && (
          <div className="space-y-6">
            <IntroOutroConfig
              type="intro"
              value={introSettings}
              onChange={onIntroSettingsChange}
              templates={introTemplates}
              disabled={disabled}
            />

            <IntroOutroConfig
              type="outro"
              value={outroSettings}
              onChange={onOutroSettingsChange}
              templates={outroTemplates}
              disabled={disabled}
            />
          </div>
        )}

        {/* Brand Tab */}
        {activeTab === 'brand' && (
          <BrandSettingsPanel
            value={brandSettings}
            onChange={onBrandSettingsChange}
            brandAssets={brandAssets}
            onAssetsChange={onBrandAssetsChange}
            disabled={disabled}
          />
        )}

        {/* Avatar Tab */}
        {activeTab === 'avatar' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">Enable AI Avatar</label>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={avatarConfig.enabled}
                  onChange={(e) => onAvatarConfigChange({ ...avatarConfig, enabled: e.target.checked })}
                  disabled={disabled}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {avatarConfig.enabled && (
              <div className="space-y-4">
                {/* Provider Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Avatar Provider</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['heygen', 'higgsfield', 'falai', 'klingai'] as const).map((provider) => (
                      <button
                        key={provider}
                        type="button"
                        onClick={() => onAvatarConfigChange({ ...avatarConfig, provider })}
                        disabled={disabled}
                        className={`
                          px-4 py-3 rounded-lg border-2 transition-all text-sm
                          ${avatarConfig.provider === provider
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-gray-200 hover:border-gray-300 text-gray-600'
                          }
                        `}
                      >
                        {provider === 'heygen' && '🎭 HeyGen'}
                        {provider === 'higgsfield' && '🎬 Higgsfield'}
                        {provider === 'falai' && '🤖 fal.ai'}
                        {provider === 'klingai' && '🎥 Kling AI'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* HeyGen Avatar Selection */}
                {avatarConfig.provider === 'heygen' && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Select Avatar</label>
                    <select
                      value={avatarConfig.avatarId || ''}
                      onChange={(e) => onAvatarConfigChange({ ...avatarConfig, avatarId: e.target.value })}
                      disabled={disabled}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select an avatar...</option>
                      {HEYGEN_AVATARS.map((avatar) => (
                        <option key={avatar.id} value={avatar.id}>
                          {avatar.name} ({avatar.gender})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Avatar ID (non-HeyGen) */}
                {avatarConfig.provider !== 'heygen' && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Avatar ID</label>
                    <input
                      type="text"
                      value={avatarConfig.avatarId || ''}
                      onChange={(e) => onAvatarConfigChange({ ...avatarConfig, avatarId: e.target.value })}
                      disabled={disabled}
                      placeholder="Enter avatar ID"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                )}

                {/* Custom Avatar Image */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Custom Avatar Image URL</label>
                  <input
                    type="text"
                    value={avatarConfig.customAvatarImage || ''}
                    onChange={(e) => onAvatarConfigChange({ ...avatarConfig, customAvatarImage: e.target.value })}
                    disabled={disabled}
                    placeholder="https://..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* HeyGen Voice Selection */}
                {avatarConfig.provider === 'heygen' && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700">Select Voice</label>
                    <select
                      value={avatarConfig.voiceId || ''}
                      onChange={(e) => onAvatarConfigChange({ ...avatarConfig, voiceId: e.target.value })}
                      disabled={disabled}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select a voice...</option>
                      {HEYGEN_VOICES.map((voice) => (
                        <option key={voice.id} value={voice.id}>
                          {voice.name} - {voice.language} ({voice.gender})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Position */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Position</label>
                  <div className="flex gap-2">
                    {(['left', 'right', 'center', 'fullscreen'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => onAvatarConfigChange({ ...avatarConfig, position: pos })}
                        disabled={disabled}
                        className={`
                          px-3 py-1.5 rounded-lg border text-sm capitalize
                          ${avatarConfig.position === pos
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300'
                          }
                        `}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scale */}
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <label className="text-sm font-medium text-gray-700">Scale</label>
                    <span className="text-sm">{Math.round(avatarConfig.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="30"
                    max="100"
                    value={avatarConfig.scale * 100}
                    onChange={(e) => onAvatarConfigChange({ ...avatarConfig, scale: Number(e.target.value) / 100 })}
                    disabled={disabled}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>

                {/* Background Type */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">Background</label>
                  <div className="flex gap-2">
                    {(['transparent', 'blur', 'brand', 'custom'] as const).map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => onAvatarConfigChange({ ...avatarConfig, backgroundType: bg })}
                        disabled={disabled}
                        className={`
                          px-3 py-1.5 rounded-lg border text-sm capitalize
                          ${avatarConfig.backgroundType === bg
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300'
                          }
                        `}
                      >
                        {bg}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
