import React, { useState } from 'react';
import { LyricLine, YtmTrack } from '../data/catalog';
import { AlbumArt } from './AlbumArt';
import { MaterialIcon } from './MaterialIcon';
import { WavyScrubber } from './WavyScrubber';

interface NowPlayingSheetProps {
  track: YtmTrack;
  queue: YtmTrack[];
  lyrics: LyricLine[];
  lyricsSynced: boolean;
  lyricsLoading: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: boolean;
  volume: number;
  muted: boolean;
  videoMode: boolean;
  wavyProgress?: boolean;
  waveIntensity?: 'subtle' | 'expressive' | 'bold';
  likedIds: Set<string>;
  sleepMinutes: number | null;
  onClose: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onToggleLike: (track: YtmTrack) => void;
  onSelectTrack: (track: YtmTrack) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleVideoMode: () => void;
  onSleepTimerChange: (mins: number | null) => void;
}

type PanelTab = 'lyrics' | 'queue' | 'timer';

export const NowPlayingSheet: React.FC<NowPlayingSheetProps> = ({
  track,
  queue,
  lyrics,
  lyricsSynced,
  lyricsLoading,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  volume,
  muted,
  videoMode,
  wavyProgress = true,
  waveIntensity = 'expressive',
  likedIds,
  sleepMinutes,
  onClose,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleShuffle,
  onToggleRepeat,
  onToggleLike,
  onSelectTrack,
  onVolumeChange,
  onToggleMute,
  onToggleVideoMode,
  onSleepTimerChange,
}) => {
  const [tab, setTab] = useState<PanelTab>('queue');
  const isLiked = likedIds.has(track.id);
  const safeDuration = duration > 0 ? duration : track.duration;

  let activeLyricIdx = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (currentTime >= lyrics[i].time) activeLyricIdx = i;
  }

  return (
    <section className="now-playing-overlay" aria-label="Now Playing" role="region">
      <div className="now-playing-backdrop" aria-hidden="true" />

      <header className="np-topbar">
        <button
          type="button"
          className="np-collapse-btn"
          onClick={onClose}
          aria-label="Collapse Now Playing"
        >
          <MaterialIcon name="keyboard_arrow_down" size={22} />
          <span>{videoMode ? 'Video' : 'Now Playing'}</span>
        </button>

        <div className="np-topbar-actions" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className={`m3-chip ${videoMode ? 'is-selected' : ''}`}
            onClick={onToggleVideoMode}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px' }}
          >
            <MaterialIcon name="tv" size={16} />
            <span>{videoMode ? 'Song Mode' : 'Video Mode'}</span>
          </button>
          {sleepMinutes !== null && (
            <span className="m3-dynamic-badge np-sleep-pill">
              <MaterialIcon name="timer" size={15} /> {sleepMinutes}m
            </span>
          )}
        </div>
      </header>

      <div className="np-split">
        {/* Left Pane: Artwork / Video & Expressive Transport */}
        <div className="np-player-pane">
          <div
            className={`np-art-frame ${isPlaying ? 'is-playing' : ''}`}
            style={{
              viewTransitionName: 'active-art',
              opacity: videoMode ? 0.08 : 1,
            } as React.CSSProperties}
          >
            <AlbumArt thumbnail={track.thumbnail} title={track.title} />
          </div>

          <div className="np-meta-row">
            <div className="np-meta-text">
              <h2
                id="np-heading"
                tabIndex={-1}
                style={{ viewTransitionName: 'active-title' } as React.CSSProperties}
              >
                {track.title}
              </h2>
              <p>
                {track.artist}
                {track.album && track.album !== 'YouTube Music' ? ` · ${track.album}` : ''}
              </p>
            </div>
            <button
              type="button"
              className={`np-like-btn ${isLiked ? 'is-liked' : ''}`}
              onClick={() => onToggleLike(track)}
              aria-label={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              aria-pressed={isLiked}
            >
              <MaterialIcon name="favorite" size={22} filled={isLiked} />
            </button>
          </div>

          <WavyScrubber
            currentTime={currentTime}
            duration={safeDuration}
            isPlaying={isPlaying}
            wavy={wavyProgress}
            waveIntensity={waveIntensity}
            onSeek={onSeek}
          />

          <div className="np-controls">
            <button
              type="button"
              className={`np-icon-btn ${shuffle ? 'is-active' : ''}`}
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
            >
              <MaterialIcon name="shuffle" size={22} />
            </button>

            <button
              type="button"
              className="np-icon-btn np-skip-btn"
              onClick={onPrev}
              aria-label="Previous track"
            >
              <MaterialIcon name="skip_previous" size={28} filled />
            </button>

            <button
              type="button"
              className="m3-morph-play np-play-btn"
              data-playing={isPlaying}
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              <MaterialIcon name={isPlaying ? 'pause' : 'play_arrow'} size={34} filled />
            </button>

            <button
              type="button"
              className="np-icon-btn np-skip-btn"
              onClick={onNext}
              aria-label="Next track"
            >
              <MaterialIcon name="skip_next" size={28} filled />
            </button>

            <button
              type="button"
              className={`np-icon-btn ${repeat ? 'is-active' : ''}`}
              onClick={onToggleRepeat}
              aria-label="Toggle repeat"
              aria-pressed={repeat}
            >
              <MaterialIcon name="repeat" size={22} />
            </button>
          </div>

          <div className="np-volume-row">
            <button
              type="button"
              className="np-vol-btn"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              <MaterialIcon name={muted || volume === 0 ? 'volume_off' : 'volume_up'} size={20} />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : Math.round(volume * 100)}
              aria-label="Volume"
              className="m3-slider"
              style={
                {
                  '--attr-min': 0,
                  '--attr-max': 100,
                  '--control-value': muted ? 0 : Math.round(volume * 100),
                } as React.CSSProperties
              }
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            />
          </div>
        </div>

        {/* Right Pane: Up Next / Synced Lyrics / Sleep Timer */}
        <div className="np-side-pane">
          <div className="np-tabs" role="tablist" aria-label="Player panels">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'queue'}
              className={`np-tab-btn ${tab === 'queue' ? 'is-selected' : ''}`}
              onClick={() => setTab('queue')}
            >
              <MaterialIcon name="queue_music" size={18} />
              <span>Up Next</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'lyrics'}
              className={`np-tab-btn ${tab === 'lyrics' ? 'is-selected' : ''}`}
              onClick={() => setTab('lyrics')}
            >
              <MaterialIcon name="lyrics" size={18} />
              <span>Lyrics</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'timer'}
              className={`np-tab-btn ${tab === 'timer' ? 'is-selected' : ''}`}
              onClick={() => setTab('timer')}
            >
              <MaterialIcon name="timer" size={18} />
              <span>Sleep</span>
            </button>
          </div>

          <div className="np-tab-body">
            {tab === 'queue' && (
              <div className="np-queue-list">
                {queue.map((item) => {
                  const active = item.id === track.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`np-queue-item ${active ? 'is-active' : ''}`}
                      onClick={() => onSelectTrack(item)}
                    >
                      <div className="np-queue-thumb">
                        <AlbumArt thumbnail={item.thumbnail} title={item.title} />
                      </div>
                      <div className="np-queue-info">
                        <strong>{item.title}</strong>
                        <span>{item.artist}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'lyrics' && (
              <div className="np-lyrics-list">
                {lyricsLoading && (
                  <p style={{ color: 'var(--md-on-surface-variant)' }}>Loading lyrics from LRCLIB & YouTube Music...</p>
                )}
                {!lyricsLoading && lyrics.length === 0 && (
                  <p style={{ color: 'var(--md-on-surface-variant)' }}>
                    No lyrics found for this track yet.
                  </p>
                )}
                {!lyricsLoading &&
                  lyrics.map((line, idx) => (
                    <button
                      key={`${line.time}-${idx}`}
                      type="button"
                      className={`np-lyric-line ${
                        lyricsSynced
                          ? idx === activeLyricIdx
                            ? 'is-current'
                            : idx < activeLyricIdx
                              ? 'is-past'
                              : ''
                          : ''
                      }`}
                      onClick={() => lyricsSynced && onSeek(line.time)}
                    >
                      {line.text}
                    </button>
                  ))}
              </div>
            )}

            {tab === 'timer' && (
              <div className="np-eq-panel">
                <p style={{ margin: 0, color: 'var(--md-on-surface-variant)', fontSize: '0.92rem' }}>
                  Automatically pause YouTube Music playback after a set duration.
                </p>
                <div className="np-sleep-chips" style={{ flexWrap: 'wrap' }}>
                  {[null, 10, 15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins ?? 'off'}
                      type="button"
                      className={`m3-chip ${sleepMinutes === mins ? 'is-selected' : ''}`}
                      onClick={() => onSleepTimerChange(mins)}
                    >
                      {mins === null ? 'Timer Off' : `${mins} minutes`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
