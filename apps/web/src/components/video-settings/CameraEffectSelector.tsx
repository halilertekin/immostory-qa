'use client';

import { CameraEffect } from '@dakdak/shared';
import { useState } from 'react';

interface CameraEffectSelectorProps {
  value: CameraEffect;
  onChange: (value: CameraEffect) => void;
  disabled?: boolean;
}

interface EffectOption {
  id: CameraEffect;
  name: string;
  description: string;
  icon: string;
  category: 'zoom' | 'pan' | 'movement' | 'angle' | 'special';
}

const effects: EffectOption[] = [
  { id: 'none', name: 'None', description: 'Static image', icon: '⏸️', category: 'special' },
  { id: 'dolly_zoom', name: 'Dolly Zoom', description: 'Vertigo effect', icon: '🎬', category: 'special' },
  { id: 'pull_out', name: 'Pull Out', description: 'Camera moves away', icon: '⬅️', category: 'movement' },
  { id: 'push_in', name: 'Push In', description: 'Camera moves toward', icon: '➡️', category: 'movement' },
  { id: 'aerial_drone', name: 'Aerial Drone', description: 'Drone footage', icon: '🚁', category: 'angle' },
  { id: 'zoom_in', name: 'Zoom In', description: 'Zoom closer', icon: '🔍', category: 'zoom' },
  { id: 'zoom_out', name: 'Zoom Out', description: 'Zoom away', icon: '🔎', category: 'zoom' },
  { id: 'pan_left', name: 'Pan Left', description: 'Horizontal left', icon: '◀️', category: 'pan' },
  { id: 'pan_right', name: 'Pan Right', description: 'Horizontal right', icon: '▶️', category: 'pan' },
  { id: 'orbit_left', name: 'Orbit Left', description: 'Circular left', icon: '↩️', category: 'movement' },
  { id: 'orbit_right', name: 'Orbit Right', description: 'Circular right', icon: '↪️', category: 'movement' },
  { id: 'low_angle', name: 'Low Angle', description: 'Looking up', icon: '📐', category: 'angle' },
  { id: 'high_angle', name: 'High Angle', description: 'Looking down', icon: '📏', category: 'angle' },
  { id: 'crane_up', name: 'Crane Up', description: 'Rising shot', icon: '🏗️', category: 'movement' },
  { id: 'crane_down', name: 'Crane Down', description: 'Descending shot', icon: '🏗️', category: 'movement' },
];

const categories = [
  { id: 'all', label: 'All Effects' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'pan', label: 'Pan' },
  { id: 'movement', label: 'Movement' },
  { id: 'angle', label: 'Angle' },
  { id: 'special', label: 'Special' },
];

export function CameraEffectSelector({ value, onChange, disabled }: CameraEffectSelectorProps) {
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const filteredEffects = activeCategory === 'all'
    ? effects
    : effects.filter((e) => e.category === activeCategory);

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-gray-700">Camera Effect</label>
      
      {/* Category Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            className={`
              px-3 py-1.5 text-sm rounded-full whitespace-nowrap transition-all
              ${activeCategory === cat.id
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }
            `}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Effects Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
        {filteredEffects.map((effect) => (
          <button
            key={effect.id}
            type="button"
            onClick={() => onChange(effect.id)}
            disabled={disabled}
            className={`
              flex flex-col items-center p-3 rounded-lg border-2 transition-all
              ${value === effect.id
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-200 hover:border-gray-300 text-gray-600'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            <span className="text-xl mb-1">{effect.icon}</span>
            <span className="text-xs font-medium text-center">{effect.name}</span>
          </button>
        ))}
      </div>

      {/* Selected Effect Description */}
      {value !== 'none' && (
        <div className="text-sm text-gray-500">
          Selected: <span className="font-medium text-gray-700">
            {effects.find((e) => e.id === value)?.name}
          </span> - {effects.find((e) => e.id === value)?.description}
        </div>
      )}
    </div>
  );
}
