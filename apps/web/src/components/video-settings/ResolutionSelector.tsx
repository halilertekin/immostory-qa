'use client';

import { VideoResolution } from '@dakdak/shared';

interface ResolutionSelectorProps {
  value: VideoResolution;
  onChange: (value: VideoResolution) => void;
  disabled?: boolean;
  is4KEnabled?: boolean;
}

const resolutions: { value: VideoResolution; label: string; description: string; premium?: boolean }[] = [
  { value: '720p', label: 'HD 720p', description: '1280×720' },
  { value: '1080p', label: 'Full HD 1080p', description: '1920×1080' },
  { value: '4k', label: '4K UHD', description: '3840×2160', premium: true },
];

export function ResolutionSelector({ value, onChange, disabled, is4KEnabled = false }: ResolutionSelectorProps) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">Video Resolution</label>
      <div className="flex gap-3">
        {resolutions.map((resolution) => {
          const isDisabled = disabled || (resolution.premium && !is4KEnabled);
          return (
            <button
              key={resolution.value}
              type="button"
              onClick={() => !isDisabled && onChange(resolution.value)}
              disabled={isDisabled}
              className={`
                flex flex-col items-center justify-center px-4 py-3 rounded-lg border-2 transition-all relative
                ${value === resolution.value
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-200 hover:border-gray-300 text-gray-600'
                }
                ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              `}
            >
              {resolution.premium && (
                <span className="absolute -top-2 -right-2 bg-yellow-400 text-yellow-900 text-xs px-2 py-0.5 rounded-full font-medium">
                  PRO
                </span>
              )}
              <span className="text-sm font-medium">{resolution.label}</span>
              <span className="text-xs text-gray-500">{resolution.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
