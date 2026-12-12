export type MoodCategory = 'All' | 'Energize' | 'Focus' | 'Chill' | 'Late Night' | 'Workout';

export interface LyricLine {
  time: number;
  text: string;
}

export interface YtmTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  thumbnail: string;
  type: 'song' | 'video';
}

export interface YtmCollection {
  id: string;
  title: string;
  subtitle: string;
  thumbnail: string;
  itemType: 'playlist' | 'album' | 'artist';
}

export interface YtmShelf {
  title: string;
  tracks: YtmTrack[];
  collections: YtmCollection[];
  genres?: Array<{ title: string; color?: string }>;
}

export const MOODS: MoodCategory[] = ['All', 'Energize', 'Focus', 'Chill', 'Late Night', 'Workout'];

export const MOOD_SEARCH_QUERIES: Record<Exclude<MoodCategory, 'All'>, string> = {
  Energize: 'upbeat feel good pop electronic hits',
  Focus: 'deep focus ambient instrumental study music',
  Chill: 'chill lofi indie acoustic relax',
  'Late Night': 'late night r&b synthwave midnight drive',
  Workout: 'high energy workout gym electronic bass',
};
