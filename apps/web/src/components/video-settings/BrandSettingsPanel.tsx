'use client';

import { useState } from 'react';
import { LogoPosition } from '@dakdak/shared';
import { brandApi } from '@/lib/api';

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

interface BrandSettingsPanelProps {
  value: BrandSettings;
  onChange: (value: BrandSettings) => void;
  brandAssets?: { id: string; name: string; type: string; url: string }[];
  onAssetsChange?: (assets: { id: string; name: string; type: string; url: string }[]) => void;
  disabled?: boolean;
}

const logoPositions: { value: LogoPosition; label: string }[] = [
  { value: 'top-left', label: 'Top Left' },
  { value: 'top-right', label: 'Top Right' },
  { value: 'bottom-left', label: 'Bottom Left' },
  { value: 'bottom-right', label: 'Bottom Right' },
  { value: 'center', label: 'Center' },
];

export function BrandSettingsPanel({
  value,
  onChange,
  brandAssets = [],
  onAssetsChange,
  disabled,
}: BrandSettingsPanelProps) {
  const [uploading, setUploading] = useState<{ logo: boolean; watermark: boolean }>({
    logo: false,
    watermark: false,
  });
  const [uploadError, setUploadError] = useState('');

  const refreshAssets = async () => {
    if (!onAssetsChange) return;
    const response = await brandApi.getAssets();
    onAssetsChange(
      (response.assets || []).map((asset) => ({
        id: asset.id,
        name: asset.name,
        type: asset.type,
        url: asset.filePath,
      }))
    );
  };

  const handleUpload = async (type: 'logo' | 'watermark', file: File) => {
    if (!file) return;
    setUploadError('');
    setUploading((prev) => ({ ...prev, [type]: true }));
    try {
      await brandApi.uploadAsset({
        file,
        name: file.name,
        type,
      });
      await refreshAssets();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading((prev) => ({ ...prev, [type]: false }));
    }
  };

  const logos = brandAssets.filter((a) => a.type === 'logo');
  const watermarks = brandAssets.filter((a) => a.type === 'watermark');

  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium text-gray-700">Brand Settings</label>

      {/* Logo Settings */}
      <div className="p-4 border border-gray-200 rounded-lg space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">Logo Overlay</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={value.logoEnabled}
              onChange={(e) => onChange({ ...value, logoEnabled: e.target.checked })}
              disabled={disabled}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
          </label>
        </div>

        {value.logoEnabled && (
          <div className="space-y-4">
            {/* Upload Logo */}
            <div className="space-y-2">
              <label className="text-sm text-gray-600">Upload Logo</label>
              <input
                type="file"
                accept="image/*"
                disabled={disabled || uploading.logo}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload('logo', file);
                }}
                className="block w-full text-sm text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
              {uploading.logo && <p className="text-xs text-gray-500">Uploading...</p>}
            </div>

            {/* Logo Selection */}
            {logos.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm text-gray-600">Select Logo</label>
                <select
                  value={value.logoPath || ''}
                  onChange={(e) => onChange({ ...value, logoPath: e.target.value || undefined })}
                  disabled={disabled}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a logo...</option>
                  {logos.map((logo) => (
                    <option key={logo.id} value={logo.url}>
                      {logo.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Position */}
            <div className="space-y-2">
              <label className="text-sm text-gray-600">Position</label>
              <div className="flex flex-wrap gap-2">
                {logoPositions.map((pos) => (
                  <button
                    key={pos.value}
                    type="button"
                    onClick={() => onChange({ ...value, logoPosition: pos.value })}
                    disabled={disabled}
                    className={`
                      px-3 py-1.5 text-sm rounded-lg border transition-all
                      ${value.logoPosition === pos.value
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      }
                    `}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Opacity & Scale */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <label className="text-sm text-gray-600">Opacity</label>
                  <span className="text-sm">{Math.round(value.logoOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={value.logoOpacity * 100}
                  onChange={(e) => onChange({ ...value, logoOpacity: Number(e.target.value) / 100 })}
                  disabled={disabled}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <label className="text-sm text-gray-600">Scale</label>
                  <span className="text-sm">{Math.round(value.logoScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="50"
                  value={value.logoScale * 100}
                  onChange={(e) => onChange({ ...value, logoScale: Number(e.target.value) / 100 })}
                  disabled={disabled}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Watermark Settings */}
      <div className="p-4 border border-gray-200 rounded-lg space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">Watermark</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={value.watermarkEnabled}
              onChange={(e) => onChange({ ...value, watermarkEnabled: e.target.checked })}
              disabled={disabled}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
          </label>
        </div>

        {value.watermarkEnabled && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm text-gray-600">Upload Watermark</label>
              <input
                type="file"
                accept="image/*"
                disabled={disabled || uploading.watermark}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload('watermark', file);
                }}
                className="block w-full text-sm text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-green-50 file:text-green-700 hover:file:bg-green-100"
              />
              {uploading.watermark && <p className="text-xs text-gray-500">Uploading...</p>}
            </div>
            {watermarks.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm text-gray-600">Select Watermark</label>
                <select
                  value={value.watermarkPath || ''}
                  onChange={(e) => onChange({ ...value, watermarkPath: e.target.value || undefined })}
                  disabled={disabled}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a watermark...</option>
                  {watermarks.map((wm) => (
                    <option key={wm.id} value={wm.url}>
                      {wm.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-2">
              <div className="flex justify-between">
                <label className="text-sm text-gray-600">Opacity</label>
                <span className="text-sm">{Math.round(value.watermarkOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={value.watermarkOpacity * 100}
                onChange={(e) => onChange({ ...value, watermarkOpacity: Number(e.target.value) / 100 })}
                disabled={disabled}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-green-500"
              />
            </div>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="text-xs text-red-600">{uploadError}</div>
      )}

      {/* Show In Settings */}
      <div className="p-4 border border-gray-200 rounded-lg space-y-2">
        <label className="text-sm font-medium text-gray-700">Show Brand In</label>
        <div className="flex gap-4">
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={value.showInIntro}
              onChange={(e) => onChange({ ...value, showInIntro: e.target.checked })}
              disabled={disabled}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-gray-600">Intro</span>
          </label>
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={value.showInContent}
              onChange={(e) => onChange({ ...value, showInContent: e.target.checked })}
              disabled={disabled}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-gray-600">Content</span>
          </label>
          <label className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={value.showInOutro}
              onChange={(e) => onChange({ ...value, showInOutro: e.target.checked })}
              disabled={disabled}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-gray-600">Outro</span>
          </label>
        </div>
      </div>
    </div>
  );
}
