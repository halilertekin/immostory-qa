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
  watermark?: {
    enabled: boolean;
    text?: string;
    position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
    opacity?: number;
  };
  logoConfig?: {
    enabled: boolean;
    url: string;
    position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center';
    opacity?: number;
    scale?: number; // 0.1-1.0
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

// Helper to resolve asset URLs correctly for both remote and local files
const resolveAssetUrl = (src?: string | unknown) => {
  if (!src) return undefined;
  // Ensure src is a string
  if (typeof src !== 'string') {
    console.warn('resolveAssetUrl received non-string value:', src);
    return undefined;
  }
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('file://')) {
    return src;
  }
  if (src.startsWith('/')) {
    return `file://${src}`;
  }
  return staticFile(src);
};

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
        zIndex: 10,
      }}
    >
      <div
        style={{
          opacity: Math.min(1, Math.max(0, opacity)),
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          padding: '12px 24px',
          borderRadius: '8px',
          maxWidth: '80%',
          textAlign: 'center',
          backdropFilter: 'blur(8px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
        }}
      >
        <p
          style={{
            color: 'white',
            fontSize: 20,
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

  // Resolve video source
  const videoSrc = resolveAssetUrl(videoPath);

  if (!videoSrc) return null;

  // Estimate avatar video duration (default 5 seconds if unknown)
  const avatarDurationFrames = 5 * fps; // 5 seconds default

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 5 }}>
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

// Watermark overlay component for branding free trial videos
const WatermarkOverlay: React.FC<{
  enabled: boolean;
  text?: string;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
  opacity?: number;
}> = ({ enabled, text = 'ImmoStory AI', position = 'bottom-right', opacity = 0.5 }) => {
  if (!enabled) return null;

  const { width, height } = useVideoConfig();
  const padding = 40;

  // Calculate position styles
  const getPositionStyle = () => {
    switch (position) {
      case 'top-left':
        return { top: padding, left: padding };
      case 'top-right':
        return { top: padding, right: padding };
      case 'bottom-left':
        return { bottom: padding, left: padding };
      case 'bottom-right':
        return { bottom: padding, right: padding };
      case 'center':
        return {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
        };
      default:
        return { bottom: padding, right: padding };
    }
  };

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 15 }}>
      <div
        style={{
          position: 'absolute',
          ...getPositionStyle(),
          opacity,
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        {/* Logo/Icon placeholder - using text for now */}
        <div
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            padding: '12px 20px',
            borderRadius: '8px',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.3)',
            border: '2px solid rgba(255, 255, 255, 0.5)',
          }}
        >
          <div
            style={{
              color: '#1a1a1a',
              fontSize: 24,
              fontWeight: 700,
              fontFamily: 'system-ui, -apple-system, sans-serif',
              letterSpacing: '0.5px',
              whiteSpace: 'nowrap',
            }}
          >
            {text}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Logo overlay component for customer branding
const LogoOverlay: React.FC<{
  enabled: boolean;
  url: string;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center';
  opacity?: number;
  scale?: number;
}> = ({
  enabled,
  url,
  position = 'top-right',
  opacity = 0.9,
  scale = 0.15,
}) => {
    if (!enabled || !url) return null;

    const { width, height } = useVideoConfig();
    const padding = 40;
    const logoSize = Math.min(width, height) * scale;
    const logoSrc = resolveAssetUrl(url);

    if (!logoSrc) return null;

    // Calculate position styles
    const getPositionStyle = () => {
      const horizontalMargin = width * 0.03;

      switch (position) {
        case 'top-left':
          return { top: padding, left: horizontalMargin };
        case 'top-right':
          return { top: padding, right: horizontalMargin };
        case 'bottom-left':
          return { bottom: padding + 80, left: horizontalMargin }; // Above subtitles
        case 'bottom-right':
          return { bottom: padding + 80, right: horizontalMargin };
        case 'top-center':
          return { top: padding, left: '50%', transform: 'translateX(-50%)' };
        case 'bottom-center':
          return { bottom: padding + 80, left: '50%', transform: 'translateX(-50%)' };
        default:
          return { top: padding, right: horizontalMargin };
      }
    };

    return (
      <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 12 }}>
        <div
          style={{
            position: 'absolute',
            ...getPositionStyle(),
            opacity,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: logoSize,
              height: 'auto',
              maxHeight: logoSize * 0.6,
              objectFit: 'contain',
            }}
          >
            <img
              src={logoSrc}
              alt="Company Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
              }}
            />
          </div>
        </div>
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

  // Responsive font sizes - reduced for better visual balance
  const getFontSize = () => {
    switch (type) {
      case 'price': return 42;
      case 'title': return 36;
      default: return 28; // feature
    }
  };

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        padding: 30,
        paddingBottom: 100,
        zIndex: 2,
      }}
    >
      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px)`,
          background: 'rgba(0,0,0,0.6)',
          padding: '20px 28px',
          borderRadius: '12px',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255,255,255,0.1)',
          maxWidth: '80%',
        }}
      >
        <h1
          style={{
            color: 'white',
            fontSize: getFontSize(),
            fontWeight: 700,
            margin: 0,
            textShadow: '0 2px 8px rgba(0,0,0,0.5)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          {text}
        </h1>
        {subtext && (
          <p
            style={{
              color: 'rgba(255,255,255,0.9)',
              fontSize: 22,
              margin: '10px 0 0 0',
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

  const resolvedSrc = resolveAssetUrl(src);

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {/* Blurred Background - Increased visibility */}
      <AbsoluteFill>
        <Img
          src={resolvedSrc}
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
          src={resolvedSrc}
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
  watermark,
  logoConfig,
}) => {
  const { durationInFrames, fps } = useVideoConfig();
  const safeImages = images?.length ? images : [];

  // Calculate timing
  const perImage = Math.max(30, Math.floor(durationInFrames / Math.max(1, safeImages.length)));

  return (
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      {/* TTS Narration Audio - Full Volume */}
      {narrationAudioPath && (
        <Audio
          src={resolveAssetUrl(narrationAudioPath)}
          volume={1.0}
        />
      )}

      {/* Background Music - Lower Volume with Ducking */}
      {music && (
        <Audio
          src={resolveAssetUrl(music)}
          volume={(f) => {
            // Implement audio ducking: reduce music ONLY if narration is present
            if (narrationAudioPath) {
              return musicVolume * 0.2; // 20% volume when narration is active
            }
            return musicVolume; // Full volume otherwise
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

      {/* Watermark Overlay - for free trials/previews */}
      {watermark && watermark.enabled && (
        <WatermarkOverlay
          enabled={watermark.enabled}
          text={watermark.text}
          position={watermark.position}
          opacity={watermark.opacity}
        />
      )}

      {/* Logo Overlay - for customer branding */}
      {logoConfig && logoConfig.enabled && (
        <LogoOverlay
          enabled={logoConfig.enabled}
          url={logoConfig.url}
          position={logoConfig.position}
          opacity={logoConfig.opacity}
          scale={logoConfig.scale}
        />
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

