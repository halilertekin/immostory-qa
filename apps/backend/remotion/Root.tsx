import React from 'react';
import { Composition } from 'remotion';
import { ListingVideo, ListingVideoProps } from './ListingVideo';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ListingVideo"
      component={ListingVideo}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        images: [],
        title: 'Modern Apartment',
        price: '€450,000',
        address: 'Brussels, Belgium',
        features: ['3 Bedrooms', '2 Bathrooms', 'Garden'],
        durationInSeconds: 45,
        width: 1080,
        height: 1920,
        fps: 30,
        motionProfile: 'classic',
        musicVolume: 0.3,
        subtitles: [],
        avatarConfig: undefined,
      }}
      calculateMetadata={({ props }) => {
        const fps = props.fps ?? 30;
        const durationInSeconds = props.durationInSeconds ?? 45;
        const width = props.width ?? 1080;
        const height = props.height ?? 1920;
        return {
          durationInFrames: Math.max(1, Math.round(durationInSeconds * fps)),
          fps,
          width,
          height,
        };
      }}
    />
  );
};
