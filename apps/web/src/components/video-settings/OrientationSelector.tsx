'use client';

import { VideoOrientation } from '@dakdak/shared';

interface OrientationSelectorProps {
  value: VideoOrientation;
  onChange: (value: VideoOrientation) => void;
  disabled?: boolean;
}

const orientations: { value: VideoOrientation; label: string; icon: string; ratio: string }[] = [
  { value: 'landscape', label: 'Landscape', icon: '🖥️', ratio: '16:9' },
  { value: 'portrait', label: 'Portrait', icon: '📱', ratio: '9:16' },
  { value: 'square', label: 'Square', icon: '⬜', ratio: '1:1' },
];

export function OrientationSelector({ value, onChange, disabled }: OrientationSelectorProps) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">Video Orientation</label>
      <div className="flex gap-3">
        {orientations.map((orientation) => (
          <button
            key={orientation.value}
            type="button"
            onClick={() => onChange(orientation.value)}
            disabled={disabled}
            className={`
              flex flex-col items-center justify-center p-4 rounded-lg border-2 transition-all
              ${value === orientation.value
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-200 hover:border-gray-300 text-gray-600'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            <span className="text-2xl mb-1">{orientation.icon}</span>
            <span className="text-sm font-medium">{orientation.label}</span>
            <span className="text-xs text-gray-500">{orientation.ratio}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
