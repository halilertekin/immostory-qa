export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  mood: string;
  bpm?: number;
  durationSeconds?: number;
  url: string;
  source: string;
  license: string;
  tags?: string[];
};

export const musicCatalog: MusicTrack[] = [
  {
    id: 'mk-marketing-001',
    title: 'Marketing Rise',
    artist: 'SoundHelix',
    mood: 'upbeat',
    bpm: 120,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'promo', 'uplifting'],
  },
  {
    id: 'mk-marketing-002',
    title: 'Summer Fun',
    artist: 'SoundHelix',
    mood: 'energetic',
    bpm: 128,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'bright', 'happy'],
  },
  {
    id: 'mk-marketing-003',
    title: 'Corporate Motivation',
    artist: 'SoundHelix',
    mood: 'motivational',
    bpm: 118,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'corporate', 'clean'],
  },
  {
    id: 'mk-marketing-004',
    title: 'Brand New Day',
    artist: 'SoundHelix',
    mood: 'uplifting',
    bpm: 122,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'fresh', 'positive'],
  },
  {
    id: 'mk-marketing-005',
    title: 'Success Story',
    artist: 'SoundHelix',
    mood: 'confident',
    bpm: 116,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'success', 'presentation'],
  },
  {
    id: 'mk-marketing-006',
    title: 'Technology Innovation',
    artist: 'SoundHelix',
    mood: 'modern',
    bpm: 124,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'tech', 'future'],
  },
  {
    id: 'mk-marketing-007',
    title: 'Commercial Upbeat',
    artist: 'SoundHelix',
    mood: 'upbeat',
    bpm: 126,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'commercial', 'upbeat'],
  },
  {
    id: 'mk-marketing-008',
    title: 'A New Beginning',
    artist: 'SoundHelix',
    mood: 'inspiring',
    bpm: 110,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'inspiring', 'gentle'],
  },
  {
    id: 'mk-marketing-009',
    title: 'Happy Uplift',
    artist: 'SoundHelix',
    mood: 'happy',
    bpm: 128,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'uplift', 'positive'],
  },
  {
    id: 'mk-marketing-010',
    title: 'Digital Innovation',
    artist: 'SoundHelix',
    mood: 'energetic',
    bpm: 122,
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3',
    source: 'soundhelix',
    license: 'SoundHelix Example License',
    tags: ['marketing', 'tech', 'energetic'],
  },
];
