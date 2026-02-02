'use client';

interface AudioMixerProps {
  musicVolume: number;
  voiceVolume: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  onMusicVolumeChange: (value: number) => void;
  onVoiceVolumeChange: (value: number) => void;
  onFadeInChange: (value: number) => void;
  onFadeOutChange: (value: number) => void;
  disabled?: boolean;
}

export function AudioMixer({
  musicVolume,
  voiceVolume,
  fadeInSeconds,
  fadeOutSeconds,
  onMusicVolumeChange,
  onVoiceVolumeChange,
  onFadeInChange,
  onFadeOutChange,
  disabled,
}: AudioMixerProps) {
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-gray-700">Audio Settings</label>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Voice Volume */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-sm text-gray-600">Voice Volume</label>
            <span className="text-sm font-medium">{Math.round(voiceVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={voiceVolume * 100}
            onChange={(e) => onVoiceVolumeChange(Number(e.target.value) / 100)}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
        </div>

        {/* Music Volume */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-sm text-gray-600">Music Volume</label>
            <span className="text-sm font-medium">{Math.round(musicVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={musicVolume * 100}
            onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-green-500"
          />
        </div>

        {/* Fade In */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-sm text-gray-600">Fade In</label>
            <span className="text-sm font-medium">{fadeInSeconds}s</span>
          </div>
          <input
            type="range"
            min="0"
            max="5"
            step="0.5"
            value={fadeInSeconds}
            onChange={(e) => onFadeInChange(Number(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
          />
        </div>

        {/* Fade Out */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-sm text-gray-600">Fade Out</label>
            <span className="text-sm font-medium">{fadeOutSeconds}s</span>
          </div>
          <input
            type="range"
            min="0"
            max="5"
            step="0.5"
            value={fadeOutSeconds}
            onChange={(e) => onFadeOutChange(Number(e.target.value))}
            disabled={disabled}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
          />
        </div>
      </div>
    </div>
  );
}
