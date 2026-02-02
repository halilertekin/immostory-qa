'use client';

import { TransitionType } from '@dakdak/shared';

interface IntroOutroSettings {
  enabled: boolean;
  templateId?: string;
  customVideoPath?: string;
  duration: number;
  transition: TransitionType;
}

interface IntroOutroConfigProps {
  type: 'intro' | 'outro';
  value: IntroOutroSettings;
  onChange: (value: IntroOutroSettings) => void;
  templates?: { id: string; name: string; thumbnailUrl?: string }[];
  disabled?: boolean;
}

const transitions: { value: TransitionType; label: string }[] = [
  { value: 'fade', label: 'Fade' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'none', label: 'None' },
];

export function IntroOutroConfig({
  type,
  value,
  onChange,
  templates = [],
  disabled,
}: IntroOutroConfigProps) {
  const title = type === 'intro' ? 'Intro Video' : 'Outro Video';

  return (
    <div className="space-y-4 p-4 border border-gray-200 rounded-lg">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-gray-700">{title}</label>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
            disabled={disabled}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
        </label>
      </div>

      {value.enabled && (
        <div className="space-y-4">
          {/* Template Selection */}
          {templates.length > 0 && (
            <div className="space-y-2">
              <label className="text-sm text-gray-600">Template</label>
              <select
                value={value.templateId || ''}
                onChange={(e) => onChange({ ...value, templateId: e.target.value || undefined })}
                disabled={disabled}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Custom / Upload</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Duration */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-sm text-gray-600">Duration</label>
              <span className="text-sm font-medium">{value.duration}s</span>
            </div>
            <input
              type="range"
              min="1"
              max="10"
              value={value.duration}
              onChange={(e) => onChange({ ...value, duration: Number(e.target.value) })}
              disabled={disabled}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>

          {/* Transition */}
          <div className="space-y-2">
            <label className="text-sm text-gray-600">Transition</label>
            <div className="flex gap-2">
              {transitions.map((transition) => (
                <button
                  key={transition.value}
                  type="button"
                  onClick={() => onChange({ ...value, transition: transition.value })}
                  disabled={disabled}
                  className={`
                    px-3 py-1.5 text-sm rounded-lg border transition-all
                    ${value.transition === transition.value
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                    }
                    ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                  `}
                >
                  {transition.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
