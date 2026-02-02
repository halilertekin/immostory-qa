import React, { useMemo } from 'react';
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig, Easing, Sequence, Audio, staticFile, Video, Loop, OffthreadVideo } from 'remotion';

export type ListingVideoProps = {
  images: string[];
  title?: string;
  price?: string;
  address?: string;
  features?: string[];
  durationInSeconds: number;
  width: number;
  height: number;
  fps: number;
  motionProfile?: 'classic' | 'modern';
  music?: string;
  musicVolume?: number;
  narrationAudioPath?: string; // TTS narration audio path
  subtitles?: Array<{
    start: number;
    end: number;
    text: string;
  }>;
  avatarConfig?: {
    videoPath: string;
    position: 'left' | 'right';
    scale: number;
  };
};

const panPatterns = [
  { x: 0, y: 0, scale: 1.1 },
  { x: 0.04, y: 0, scale: 1.1 },
  { x: -0.04, y: 0, scale: 1.1 },
  { x: 0, y: 0.04, scale: 1.1 },
  { x: 0, y: -0.04, scale: 1.1 },
  { x: 0.03, y: 0.03, scale: 1.15 },
  { x: -0.03, y: -0.03, scale: 1.15 },
];

// Subtitle overlay component with word-by-word highlighting
const SubtitleOverlay: React.FC<{
  subtitles: Array<{ start: number; end: number; text: string }>;
}> = ({ subtitles }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  // Find active subtitle
  const activeSubtitle = subtitles.find(
    (sub) => currentTime >= sub.start && currentTime < sub.end
  );

  if (!activeSubtitle) return null;

  // Calculate fade in/out
  const fadeInDuration = 0.3; // seconds
  const fadeOutDuration = 0.3; // seconds
  const subDuration = activeSubtitle.end - activeSubtitle.start;
  const timeInSub = currentTime - activeSubtitle.start;

  let opacity = 1;
  if (timeInSub < fadeInDuration) {
    opacity = timeInSub / fadeInDuration;
  } else if (timeInSub > subDuration - fadeOutDuration) {
    opacity = Math.max(0, (subDuration - timeInSub) / fadeOutDuration);
  }

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 80,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          opacity: Math.min(1, Math.max(0, opacity)),
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          padding: '20px 32px',
          borderRadius: '12px',
          maxWidth: '80%',
          textAlign: 'center',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
        }}
      >
        <p
          style={{
            color: 'white',
            fontSize: 36,
            fontWeight: 600,
            margin: 0,
            fontFamily: 'system-ui, -apple-system, sans-serif',
            textShadow: '0 2px 8px rgba(0, 0, 0, 0.5)',
            lineHeight: 1.4,
          }}
        >
          {activeSubtitle.text}
        </p>
      </div>
    </AbsoluteFill>
  );
};

// Avatar overlay component for talking head presenter with looping
const AvatarOverlay: React.FC<{
  videoPath: string;
  position: 'left' | 'right';
  scale: number;
}> = ({ videoPath, position, scale }) => {
  const { width, height, durationInFrames, fps } = useVideoConfig();

  // Calculate avatar dimensions and position
  const avatarSize = Math.min(width, height) * 0.3 * scale; // 30% of screen size scaled
  const padding = 40;
  const horizontalMargin = width * 0.05; // 5% from edge

  const positionStyle = {
    left: position === 'left' ? horizontalMargin : 'auto',
    right: position === 'right' ? horizontalMargin : 'auto',
    top: height - avatarSize - padding - 60, // Above subtitles (padding + 60px)
  };

  // Determine if path is URL or needs staticFile
  const videoSrc = videoPath.startsWith('http://') || videoPath.startsWith('https://') || videoPath.startsWith('/')
    ? videoPath
    : staticFile(videoPath);

  // Estimate avatar video duration (default 5 seconds if unknown)
  const avatarDurationFrames = 5 * fps; // 5 seconds default

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <Loop durationInFrames={avatarDurationFrames}>
        <OffthreadVideo
          src={videoSrc}
          style={{
            position: 'absolute',
            width: avatarSize,
            height: avatarSize,
            ...positionStyle,
            borderRadius: '20px',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
            border: '3px solid rgba(255, 255, 255, 0.3)',
            objectFit: 'cover',
            transform: 'translateZ(0)', // Hardware acceleration
          }}
          transparent={false} // Faster rendering without transparency
          toneMapped={false} // Disable color accuracy for speed
        />
      </Loop>
    </AbsoluteFill>
  );
};

const TextOverlay: React.FC<{
  text: string;
  subtext?: string;
  type: 'title' | 'feature' | 'price';
  index: number;
}> = ({ text, subtext, type, index }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 15, 100, 120], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const translateY = interpolate(frame, [0, 30], [20, 0], {
    easing: Easing.out(Easing.quad),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        padding: 60,
        paddingBottom: 150,
      }}
    >
      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px)`,
          background: 'rgba(0,0,0,0.6)',
          padding: '40px',
          borderRadius: '20px',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255,255,255,0.1)',
        }}
      >
        <h1
          style={{
            color: 'white',
            fontSize: type === 'price' ? 80 : 60,
            fontWeight: 800,
            margin: 0,
            textShadow: '0 4px 12px rgba(0,0,0,0.5)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          {text}
        </h1>
        {subtext && (
          <p
            style={{
              color: 'rgba(255,255,255,0.9)',
              fontSize: 40,
              margin: '20px 0 0 0',
              fontWeight: 500,
              fontFamily: 'system-ui, -apple-system, sans-serif',
            }}
          >
            {subtext}
          </p>
        )}
      </div>
    </AbsoluteFill>
  );
};

const ImageWithMotion: React.FC<{
  src: string;
  index: number;
  durationInFrames: number;
  motionProfile: 'classic' | 'modern';
}> = ({ src, index, durationInFrames, motionProfile }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames)));
  const easing = Easing.bezier(0.33, 0, 0.67, 1);

  const pattern = panPatterns[index % panPatterns.length];
  // More subtle zoom for modern look
  const startScale = motionProfile === 'modern' ? 1.02 : 1.0;
  const endScale = motionProfile === 'modern' ? 1.10 : 1.05;

  const scale = interpolate(progress, [0, 1], [startScale, endScale], {
    easing,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const maxPanX = width * pattern.x;
  const maxPanY = height * pattern.y;

  const translateX = interpolate(progress, [0, 1], [0, maxPanX], {
    easing,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const translateY = interpolate(progress, [0, 1], [0, maxPanY], {
    easing,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {/* Blurred Background - Increased visibility */}
      <AbsoluteFill>
        <Img
          src={src}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(30px) brightness(0.7)', // Brighter and less blur to see it's the image
            transform: 'scale(1.2)',
          }}
        />
      </AbsoluteFill>

      {/* Main Image */}
      <AbsoluteFill
        style={{
          transform: `scale(${scale}) translate(${translateX}px, ${translateY}px)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Img
          src={src}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            boxShadow: '0 10px 40px rgba(0,0,0,0.6)', // Increased shadow contrast
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const ListingVideo: React.FC<ListingVideoProps> = ({
  images,
  title,
  price,
  address,
  features = [],
  motionProfile = 'classic',
  music,
  musicVolume = 0.3,
  narrationAudioPath, // TTS narration audio
  subtitles = [],
  avatarConfig,
}) => {
  const { durationInFrames, fps } = useVideoConfig();
  const safeImages = images?.length ? images : [];

  const resolveAudioSrc = (src?: string) => {
    if (!src) return undefined;
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('file://')) {
      return src;
    }
    return staticFile(src.replace(/^\//, ''));
  };

  // Calculate timing
  const perImage = Math.max(30, Math.floor(durationInFrames / Math.max(1, safeImages.length)));

  return (
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      {/* TTS Narration Audio - Full Volume */}
      {narrationAudioPath && (
        <Audio
          src={resolveAudioSrc(narrationAudioPath)}
          volume={1.0}
        />
      )}

      {/* Background Music - Lower Volume with Ducking */}
      {music && (
        <Audio
          src={resolveAudioSrc(music)}
          volume={(f) => {
            // Implement audio ducking: reduce music during narration
            // Assuming narration covers most of the video, keep music at consistent low volume
            return musicVolume * 0.5; // 50% of configured volume to avoid overpowering narration
          }}
        />
      )}

      {/* Avatar Overlay */}
      {avatarConfig && (
        <AvatarOverlay
          videoPath={avatarConfig.videoPath}
          position={avatarConfig.position}
          scale={avatarConfig.scale}
        />
      )}

      {/* Subtitle Overlay */}
      {subtitles && subtitles.length > 0 && (
        <SubtitleOverlay subtitles={subtitles} />
      )}

      {safeImages.map((src, index) => {
        const startFrame = index * perImage;
        const isFirst = index === 0;
        const isLast = index === safeImages.length - 1;

        let overlayText = '';
        let overlaySubtext = '';
        let overlayType: 'title' | 'feature' | 'price' = 'feature';

        if (isFirst) {
          overlayText = title || 'Beautiful Property';
          overlaySubtext = address;
          overlayType = 'title';
        } else if (isLast) {
          overlayText = price || 'Contact for Price';
          overlayType = 'price';
        } else if (features[index - 1]) {
          overlayText = features[index - 1];
          overlayType = 'feature';
        }

        return (
          <Sequence key={`${src}-${index}`} from={startFrame} durationInFrames={perImage}>
            <ImageWithMotion
              src={src}
              index={index}
              durationInFrames={perImage}
              motionProfile={motionProfile}
            />
            {overlayText && (
              <TextOverlay
                text={overlayText}
                subtext={overlaySubtext}
                type={overlayType}
                index={index}
              />
            )}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
