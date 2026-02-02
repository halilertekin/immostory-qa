/**
 * Camera Effects Constants and Configurations
 * Defines all available camera effects and their parameters
 */

import { CameraEffect } from '@dakdak/shared';

export interface KenBurnsConfig {
  startZoom: number;
  endZoom: number;
  panX: number;
  panY: number;
  description: string;
}

export interface CameraEffectConfig {
  id: CameraEffect;
  name: string;
  description: string;
  icon: string;
  category: 'zoom' | 'pan' | 'movement' | 'angle' | 'special';
  kenBurnsConfig: KenBurnsConfig;
  aiMotionPrompt: string;
}

/**
 * Complete camera effects definitions
 */
export const CAMERA_EFFECTS: Record<CameraEffect, CameraEffectConfig> = {
  none: {
    id: 'none',
    name: 'None',
    description: 'Static image with no movement',
    icon: '⏸️',
    category: 'special',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.0, panX: 0, panY: 0, description: 'Static' },
    aiMotionPrompt: 'static image, no movement',
  },
  dolly_zoom: {
    id: 'dolly_zoom',
    name: 'Dolly Zoom',
    description: 'Camera moves while zoom adjusts perspective (Vertigo effect)',
    icon: '🎬',
    category: 'special',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.3, panX: 0, panY: 0, description: 'Dolly zoom in' },
    aiMotionPrompt: 'dolly zoom effect, camera moves forward while zooming out, dramatic perspective shift',
  },
  pull_out: {
    id: 'pull_out',
    name: 'Pull Out',
    description: 'Camera moves away from subject',
    icon: '⬅️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.4, endZoom: 1.0, panX: 0, panY: 0, description: 'Pull out reveal' },
    aiMotionPrompt: 'camera pulls back from subject, revealing more of the scene',
  },
  push_in: {
    id: 'push_in',
    name: 'Push In',
    description: 'Camera moves toward subject',
    icon: '➡️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.4, panX: 0, panY: 0, description: 'Push in focus' },
    aiMotionPrompt: 'camera pushes in toward subject, focusing on details',
  },
  aerial_drone: {
    id: 'aerial_drone',
    name: 'Aerial Drone',
    description: 'Footage from a drone above',
    icon: '🚁',
    category: 'angle',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.15, panX: 0.1, panY: -0.05, description: 'Aerial drift' },
    aiMotionPrompt: 'aerial drone footage, camera flying above the scene, smooth gliding motion',
  },
  low_angle: {
    id: 'low_angle',
    name: 'Low Angle',
    description: 'Camera low, subject looks powerful',
    icon: '📐',
    category: 'angle',
    kenBurnsConfig: { startZoom: 1.1, endZoom: 1.2, panX: 0, panY: -0.1, description: 'Low angle up' },
    aiMotionPrompt: 'low angle shot looking up, making subject appear powerful and dominant',
  },
  high_angle: {
    id: 'high_angle',
    name: 'High Angle',
    description: 'Camera high, subject looks small',
    icon: '📏',
    category: 'angle',
    kenBurnsConfig: { startZoom: 1.2, endZoom: 1.1, panX: 0, panY: 0.1, description: 'High angle down' },
    aiMotionPrompt: 'high angle shot looking down, overhead perspective',
  },
  aerial: {
    id: 'aerial',
    name: 'Aerial',
    description: 'Wide shot from the air',
    icon: '🛩️',
    category: 'angle',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.1, panX: 0.08, panY: 0, description: 'Aerial pan' },
    aiMotionPrompt: 'aerial wide shot, bird eye view of the scene',
  },
  zoom_in: {
    id: 'zoom_in',
    name: 'Zoom In',
    description: 'Camera zooms closer to subject',
    icon: '🔍',
    category: 'zoom',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.35, panX: 0, panY: 0, description: 'Zoom in center' },
    aiMotionPrompt: 'smooth zoom in toward the subject, focusing on details',
  },
  zoom_out: {
    id: 'zoom_out',
    name: 'Zoom Out',
    description: 'Camera zooms away from subject',
    icon: '🔎',
    category: 'zoom',
    kenBurnsConfig: { startZoom: 1.35, endZoom: 1.0, panX: 0, panY: 0, description: 'Zoom out reveal' },
    aiMotionPrompt: 'smooth zoom out from subject, revealing the full scene',
  },
  pan_left: {
    id: 'pan_left',
    name: 'Pan Left',
    description: 'Camera moves left horizontally',
    icon: '◀️',
    category: 'pan',
    kenBurnsConfig: { startZoom: 1.1, endZoom: 1.1, panX: -0.2, panY: 0, description: 'Pan left' },
    aiMotionPrompt: 'camera pans left, horizontal movement revealing more of the scene',
  },
  pan_right: {
    id: 'pan_right',
    name: 'Pan Right',
    description: 'Camera moves right horizontally',
    icon: '▶️',
    category: 'pan',
    kenBurnsConfig: { startZoom: 1.1, endZoom: 1.1, panX: 0.2, panY: 0, description: 'Pan right' },
    aiMotionPrompt: 'camera pans right, horizontal movement revealing more of the scene',
  },
  truck_left: {
    id: 'truck_left',
    name: 'Truck Left',
    description: 'Camera moves left on track',
    icon: '⏪',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.05, endZoom: 1.15, panX: -0.15, panY: 0, description: 'Truck left' },
    aiMotionPrompt: 'camera trucks left, parallel movement alongside the subject',
  },
  truck_right: {
    id: 'truck_right',
    name: 'Truck Right',
    description: 'Camera moves right on track',
    icon: '⏩',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.05, endZoom: 1.15, panX: 0.15, panY: 0, description: 'Truck right' },
    aiMotionPrompt: 'camera trucks right, parallel movement alongside the subject',
  },
  pedestal_down: {
    id: 'pedestal_down',
    name: 'Pedestal Down',
    description: 'Camera moves downward vertically',
    icon: '⬇️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.1, endZoom: 1.1, panX: 0, panY: 0.15, description: 'Pedestal down' },
    aiMotionPrompt: 'camera moves down vertically, tilt down motion',
  },
  pedestal_up: {
    id: 'pedestal_up',
    name: 'Pedestal Up',
    description: 'Camera moves upward vertically',
    icon: '⬆️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.1, endZoom: 1.1, panX: 0, panY: -0.15, description: 'Pedestal up' },
    aiMotionPrompt: 'camera moves up vertically, tilt up motion',
  },
  orbit_left: {
    id: 'orbit_left',
    name: 'Orbit Left',
    description: 'Camera orbits left around subject',
    icon: '↩️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.2, panX: -0.15, panY: 0.05, description: 'Orbit left' },
    aiMotionPrompt: 'camera orbits left around the subject, circular motion',
  },
  orbit_right: {
    id: 'orbit_right',
    name: 'Orbit Right',
    description: 'Camera orbits right around subject',
    icon: '↪️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.2, panX: 0.15, panY: 0.05, description: 'Orbit right' },
    aiMotionPrompt: 'camera orbits right around the subject, circular motion',
  },
  crane_down: {
    id: 'crane_down',
    name: 'Crane Down',
    description: 'Camera lowers on crane',
    icon: '🏗️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.0, endZoom: 1.15, panX: 0, panY: 0.12, description: 'Crane down' },
    aiMotionPrompt: 'crane shot moving down, descending from high angle',
  },
  crane_up: {
    id: 'crane_up',
    name: 'Crane Up',
    description: 'Camera rises on crane',
    icon: '🏗️',
    category: 'movement',
    kenBurnsConfig: { startZoom: 1.15, endZoom: 1.0, panX: 0, panY: -0.12, description: 'Crane up' },
    aiMotionPrompt: 'crane shot moving up, ascending to reveal the scene',
  },
};

/**
 * Get all camera effects as an array
 */
export function getCameraEffectsList(): CameraEffectConfig[] {
  return Object.values(CAMERA_EFFECTS);
}

/**
 * Get camera effects by category
 */
export function getCameraEffectsByCategory(
  category: 'zoom' | 'pan' | 'movement' | 'angle' | 'special',
): CameraEffectConfig[] {
  return getCameraEffectsList().filter((effect) => effect.category === category);
}

/**
 * Get Ken Burns config for a specific effect
 */
export function getKenBurnsConfig(effect: CameraEffect): KenBurnsConfig {
  return CAMERA_EFFECTS[effect]?.kenBurnsConfig || CAMERA_EFFECTS.none.kenBurnsConfig;
}

/**
 * Get AI motion prompt for a specific effect
 */
export function getAIMotionPrompt(effect: CameraEffect): string {
  return CAMERA_EFFECTS[effect]?.aiMotionPrompt || CAMERA_EFFECTS.none.aiMotionPrompt;
}
