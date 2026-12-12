import React, { useId } from 'react';

interface WavyScrubberProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  label?: string;
  compact?: boolean;
  wavy?: boolean;
  waveIntensity?: 'subtle' | 'expressive' | 'bold';
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const WavyScrubber: React.FC<WavyScrubberProps> = ({
  currentTime,
  duration,
  isPlaying,
  onSeek,
  label = 'Playback progress',
  compact = false,
  wavy = true,
  waveIntensity = 'expressive',
}) => {
  const rawId = useId().replace(/:/g, '');
  const patternId = `wavy-pat-${rawId}`;
  const safeDuration = Math.max(1, duration);
  const pct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  const showWave = wavy && isPlaying;
  const amp = !showWave
    ? 0
    : waveIntensity === 'subtle'
      ? compact
        ? 1.8
        : 2.6
      : waveIntensity === 'bold'
        ? compact
          ? 3.8
          : 5.5
        : compact
          ? 2.6
          : 4.0;

  // Exact 32px single-period sine wave (0 -> 2π) so -32px translateX loops seamlessly
  const wavelength = compact ? 24 : 32;
  const midY = 12;
  const half = wavelength / 2;
  const q = wavelength / 4;
  const strokeWidth = compact ? 3.2 : 3.8;

  const tilePath =
    amp === 0
      ? `M 0 ${midY} L ${wavelength} ${midY}`
      : `M 0 ${midY} Q ${q} ${midY - amp}, ${half} ${midY} T ${wavelength} ${midY}`;

  const renderTrack = () => (
    <div className="wavy-track-wrap" style={{ flex: 1, height: compact ? 22 : 28 }}>
      {/* Unfilled track starts AFTER the head dot so zero linear shadow sits under the wave */}
      <div
        className="wavy-track-bg"
        style={{ left: `calc(${pct}% + 5px)` }}
        aria-hidden="true"
      />

      {/* Active wavy/flat fill */}
      <div
        className="wavy-track-fill"
        style={{ width: `${pct}%`, height: compact ? 22 : 28 }}
        aria-hidden="true"
      >
        <svg
          className={`wavy-svg ${showWave ? 'is-playing' : ''}`}
          style={
            {
              width: `calc(100% + ${wavelength}px)`,
              height: compact ? 22 : 28,
              '--wave-shift': `-${wavelength}px`,
            } as React.CSSProperties
          }
        >
          <defs>
            <pattern
              id={patternId}
              width={wavelength}
              height={24}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={tilePath}
                fill="none"
                stroke="var(--md-primary)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
              />
            </pattern>
          </defs>
          <rect x="0" y="0" width="100%" height="24" fill={`url(#${patternId})`} />
        </svg>
      </div>

      {/* Head dot at the exact tip of progress */}
      <span
        className={`wavy-head-dot ${compact ? 'is-compact' : ''}`}
        style={{ left: `${pct}%` }}
        aria-hidden="true"
      />

      {/* Accessible native range input */}
      <input
        type="range"
        min={0}
        max={safeDuration}
        step={1}
        value={Math.floor(currentTime)}
        aria-label={label}
        aria-valuetext={`${formatTime(currentTime)} of ${formatTime(safeDuration)}`}
        className="m3-slider wavy-native-input"
        style={
          {
            '--attr-min': 0,
            '--attr-max': safeDuration,
            '--control-value': Math.floor(currentTime),
            blockSize: compact ? '1.4rem' : '2rem',
          } as React.CSSProperties
        }
        onChange={(e) => onSeek(Number(e.target.value))}
      />
    </div>
  );

  if (compact) {
    return (
      <div className="wavy-scrubber is-compact">
        <span className="wavy-compact-time">{formatTime(currentTime)}</span>
        {renderTrack()}
        <span className="wavy-compact-time">{formatTime(safeDuration)}</span>
      </div>
    );
  }

  return (
    <div className="wavy-scrubber">
      {renderTrack()}
      <div className="wavy-times">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(safeDuration)}</span>
      </div>
    </div>
  );
};
