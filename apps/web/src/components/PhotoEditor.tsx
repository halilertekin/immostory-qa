'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpIcon,
  ArrowDownIcon,
  TrashIcon,
  PhotoIcon,
  CheckIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

interface Photo {
  id: string;
  url: string;
  thumbnail?: string;
  caption?: string;
  duration?: number; // seconds to display in video
}

interface PhotoEditorProps {
  photos: Photo[];
  onPhotosChange: (photos: Photo[]) => void;
  minPhotos?: number;
  maxPhotos?: number;
  defaultPhotoDuration?: number;
}

export const PhotoEditor: React.FC<PhotoEditorProps> = ({
  photos,
  onPhotosChange,
  minPhotos = 3,
  maxPhotos = 20,
  defaultPhotoDuration = 3,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const handleSelectAll = () => {
    setSelectedIds(new Set(photos.map((p) => p.id)));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleSelectPhoto = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const handleDeleteSelected = () => {
    const filtered = photos.filter((p) => !selectedIds.has(p.id));
    onPhotosChange(filtered);
    setSelectedIds(new Set());
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newPhotos = [...photos];
    [newPhotos[index - 1], newPhotos[index]] = [newPhotos[index], newPhotos[index - 1]];
    onPhotosChange(newPhotos);
  };

  const handleMoveDown = (index: number) => {
    if (index === photos.length - 1) return;
    const newPhotos = [...photos];
    [newPhotos[index], newPhotos[index + 1]] = [newPhotos[index + 1], newPhotos[index]];
    onPhotosChange(newPhotos);
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const newPhotos = [...photos];
    const [removed] = newPhotos.splice(draggedIndex, 1);
    newPhotos.splice(index, 0, removed);
    onPhotosChange(newPhotos);
    setDraggedIndex(index);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const handleDurationChange = (index: number, duration: number) => {
    const newPhotos = [...photos];
    newPhotos[index] = { ...newPhotos[index], duration };
    onPhotosChange(newPhotos);
  };

  const totalDuration = photos.reduce((sum, photo) => sum + (photo.duration || defaultPhotoDuration), 0);

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
            Photo Timeline Editor
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            {photos.length} photos • {Math.round(totalDuration)}s total duration
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2">
          {selectedIds.size > 0 && (
            <>
              <button
                onClick={handleDeselectAll}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Deselect All
              </button>
              <button
                onClick={handleDeleteSelected}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Delete Selected ({selectedIds.size})
              </button>
            </>
          )}
          {selectedIds.size === 0 && (
            <button
              onClick={handleSelectAll}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              Select All
            </button>
          )}
        </div>
      </div>

      {/* Photo Grid */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {photos.map((photo, index) => (
            <motion.div
              key={photo.id}
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={`group flex items-center gap-4 p-4 bg-white dark:bg-gray-800 rounded-xl border-2 transition-all cursor-move ${
                selectedIds.has(photo.id)
                  ? 'border-blue-500 shadow-lg shadow-blue-500/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
              } ${draggedIndex === index ? 'opacity-50' : ''}`}
            >
              {/* Selection Checkbox */}
              <button
                onClick={() => handleSelectPhoto(photo.id)}
                className={`flex-shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all ${
                  selectedIds.has(photo.id)
                    ? 'bg-blue-500 border-blue-500'
                    : 'border-gray-300 dark:border-gray-600 hover:border-blue-400'
                }`}
              >
                {selectedIds.has(photo.id) && (
                  <CheckIcon className="w-4 h-4 text-white" />
                )}
              </button>

              {/* Thumbnail */}
              <div className="flex-shrink-0 relative">
                <img
                  src={photo.thumbnail || photo.url}
                  alt={`Photo ${index + 1}`}
                  className="w-20 h-20 object-cover rounded-lg"
                />
                <div className="absolute -top-2 -left-2 w-6 h-6 bg-blue-500 text-white text-xs font-bold rounded-full flex items-center justify-center">
                  {index + 1}
                </div>
              </div>

              {/* Photo Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-medium text-gray-900 dark:text-white truncate">
                    Photo {index + 1}
                  </span>
                  {photo.caption && (
                    <span className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {photo.caption}
                    </span>
                  )}
                </div>

                {/* Duration Control */}
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-600 dark:text-gray-400">Duration:</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    step={0.5}
                    value={photo.duration || defaultPhotoDuration}
                    onChange={(e) => handleDurationChange(index, parseFloat(e.target.value) || defaultPhotoDuration)}
                    className="w-20 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  />
                  <span className="text-xs text-gray-500 dark:text-gray-400">sec</span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleMoveUp(index)}
                  disabled={index === 0}
                  className="p-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  title="Move Up"
                >
                  <ArrowUpIcon className="w-5 h-5" />
                </button>
                <button
                  onClick={() => handleMoveDown(index)}
                  disabled={index === photos.length - 1}
                  className="p-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  title="Move Down"
                >
                  <ArrowDownIcon className="w-5 h-5" />
                </button>
                <button
                  onClick={() => {
                    const newPhotos = photos.filter((p) => p.id !== photo.id);
                    onPhotosChange(newPhotos);
                    const newSelected = new Set(selectedIds);
                    newSelected.delete(photo.id);
                    setSelectedIds(newSelected);
                  }}
                  className="p-2 text-gray-600 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all"
                  title="Remove"
                >
                  <TrashIcon className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Empty State */}
      {photos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 px-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl">
          <PhotoIcon className="w-16 h-16 text-gray-400 dark:text-gray-600 mb-4" />
          <p className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            No photos yet
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Add photos to get started with your video
          </p>
        </div>
      )}

      {/* Info */}
      {photos.length > 0 && (
        <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400">
          <p>
            Drag photos to reorder • Click to select • Use arrows to move up/down
          </p>
          <p>
            Min: {minPhotos} photos • Max: {maxPhotos} photos
          </p>
        </div>
      )}
    </div>
  );
};
