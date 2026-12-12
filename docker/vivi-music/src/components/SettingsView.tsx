import React, { useState } from 'react';
import { MaterialIcon } from './MaterialIcon';

export interface AppSettings {
  // Official YouTube Music Settings
  audioQualityWifi: 'low' | 'normal' | 'high' | 'always-high';
  audioQualityMobile: 'low' | 'normal' | 'high' | 'always-high';
  streamWifiOnly: boolean;
  audioOnly: boolean;
  normalizeVolume: boolean;
  gapless: boolean;
  crossfadeSeconds: number;
  autoplayRadio: boolean;
  rememberQueue: boolean;
  explicitFilter: boolean;
  restrictedMode: boolean;
  location: string;
  language: string;
  doubleTapSeek: 5 | 10 | 15 | 30;
  smartDownloads: boolean;
  downloadQuality: 'low' | 'normal' | 'high';
  showYtLikesInYtm: boolean;
  pauseWatchHistory: boolean;
  pauseSearchHistory: boolean;
  desktopNotifications: boolean;
  discordRpc: boolean;
  lastFmScrobble: boolean;

  // VIVI Expressive Settings
  themeMode: 'dark' | 'light' | 'amoled';
  dynamicColor: boolean;
  colorVibrancy: 'muted' | 'standard' | 'expressive';
  manualHue: number;
  wavyProgress: boolean;
  waveIntensity: 'subtle' | 'expressive' | 'bold';
  morphPlayButton: boolean;
  compactDensity: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  audioQualityWifi: 'always-high',
  audioQualityMobile: 'normal',
  streamWifiOnly: false,
  audioOnly: false,
  normalizeVolume: true,
  gapless: true,
  crossfadeSeconds: 4,
  autoplayRadio: true,
  rememberQueue: true,
  explicitFilter: false,
  restrictedMode: false,
  location: 'United States',
  language: 'English',
  doubleTapSeek: 10,
  smartDownloads: false,
  downloadQuality: 'high',
  showYtLikesInYtm: true,
  pauseWatchHistory: false,
  pauseSearchHistory: false,
  desktopNotifications: false,
  discordRpc: false,
  lastFmScrobble: false,

  themeMode: 'dark',
  dynamicColor: true,
  colorVibrancy: 'expressive',
  manualHue: 268,
  wavyProgress: true,
  waveIntensity: 'expressive',
  morphPlayButton: true,
  compactDensity: false,
};

type SettingsCategoryId =
  | 'playback'
  | 'data'
  | 'recommendations'
  | 'general'
  | 'privacy'
  | 'integrations'
  | 'appearance'
  | 'motion'
  | 'layout';

interface CategoryMeta {
  id: SettingsCategoryId;
  group: 'YouTube Music' | 'VIVI Expressive';
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}

const CATEGORIES: CategoryMeta[] = [
  {
    id: 'playback',
    group: 'YouTube Music',
    label: 'Playback & Restrictions',
    subtitle: 'Gapless, crossfade, explicit filter',
    icon: <MaterialIcon name="play_circle" size={18} />,
  },
  {
    id: 'data',
    group: 'YouTube Music',
    label: 'Data Saving & Storage',
    subtitle: 'Bitrate, Wi-Fi only, downloads',
    icon: <MaterialIcon name="download" size={18} />,
  },
  {
    id: 'recommendations',
    group: 'YouTube Music',
    label: 'Recommendations',
    subtitle: 'YouTube likes & taste profile',
    icon: <MaterialIcon name="recommend" size={18} />,
  },
  {
    id: 'general',
    group: 'YouTube Music',
    label: 'General',
    subtitle: 'Location, language, seek, devices',
    icon: <MaterialIcon name="public" size={18} />,
  },
  {
    id: 'privacy',
    group: 'YouTube Music',
    label: 'Privacy & Data',
    subtitle: 'History, playlist import, clear data',
    icon: <MaterialIcon name="shield" size={18} />,
  },
  {
    id: 'integrations',
    group: 'YouTube Music',
    label: 'Integrations',
    subtitle: 'Notifications, Discord RPC, Last.fm',
    icon: <MaterialIcon name="notifications" size={18} />,
  },
  {
    id: 'appearance',
    group: 'VIVI Expressive',
    label: 'Appearance & Monet',
    subtitle: 'AMOLED, dynamic OKLCH, vibrancy',
    icon: <MaterialIcon name="palette" size={18} />,
  },
  {
    id: 'motion',
    group: 'VIVI Expressive',
    label: 'Motion & Scrubber',
    subtitle: 'Wavy bar, amplitude, morphing',
    icon: <MaterialIcon name="auto_awesome" size={18} />,
  },
  {
    id: 'layout',
    group: 'VIVI Expressive',
    label: 'Desktop Layout',
    subtitle: 'Track density & reset',
    icon: <MaterialIcon name="tune" size={18} />,
  },
];

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onClearHistory: () => void;
  onClearLikes: () => void;
  onResetDefaults: () => void;
}

const M3Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    className={`m3e-switch ${checked ? 'is-on' : ''}`}
    onClick={() => onChange(!checked)}
  >
    <span className="m3e-switch-thumb">{checked && <MaterialIcon name="check" size={14} />}</span>
  </button>
);

function SegmentedPills<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ label: string; value: T }>;
  value: T;
  onChange: (val: T) => void;
}) {
  return (
    <div className="m3e-pill-group" role="group">
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          className={`m3e-pill-btn ${value === opt.value ? 'is-selected' : ''}`}
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  onClearHistory,
  onClearLikes,
  onResetDefaults,
}) => {
  const [activeCat, setActiveCat] = useState<SettingsCategoryId>('playback');
  const [toast, setToast] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2400);
  };

  const currentMeta = CATEGORIES.find((c) => c.id === activeCat) ?? CATEGORIES[0];

  return (
    <section className="m3e-settings-page" aria-label="Settings">
      {/* Left Category Navigation */}
      <aside className="m3e-settings-sidebar">
        {(['YouTube Music', 'VIVI Expressive'] as const).map((group) => (
          <div key={group} className="m3e-cat-group">
            <span className="m3e-cat-eyebrow">{group}</span>
            <div className="m3e-cat-list">
              {CATEGORIES.filter((c) => c.group === group).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`m3e-cat-btn ${activeCat === cat.id ? 'is-active' : ''}`}
                  onClick={() => setActiveCat(cat.id)}
                >
                  <span className="m3e-cat-icon">{cat.icon}</span>
                  <span className="m3e-cat-text">
                    <strong>{cat.label}</strong>
                    <span>{cat.subtitle}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </aside>

      {/* Right Segmented List Cards (no redundant eyebrow or duplicate icon) */}
      <div className="m3e-settings-detail">
        <header className="m3e-detail-header">
          <h2>{currentMeta.label}</h2>
          {toast && <span className="m3-dynamic-badge m3e-toast-pill">{toast}</span>}
        </header>

        {activeCat === 'playback' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Don&apos;t play music videos</strong>
                <span>Keep Now Playing in audio-only album art mode</span>
              </div>
              <M3Switch
                label="Don't play music videos"
                checked={settings.audioOnly}
                onChange={(v) => onUpdate('audioOnly', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Gapless playback</strong>
                <span>Remove silence between consecutive album tracks</span>
              </div>
              <M3Switch
                label="Gapless playback"
                checked={settings.gapless}
                onChange={(v) => onUpdate('gapless', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Dynamic volume normalization</strong>
                <span>Balance loudness evenly across tracks</span>
              </div>
              <M3Switch
                label="Dynamic volume normalization"
                checked={settings.normalizeVolume}
                onChange={(v) => onUpdate('normalizeVolume', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Crossfade ({settings.crossfadeSeconds}s)</strong>
                <span>Blend transitions between songs</span>
              </div>
              <div style={{ width: 160 }}>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={settings.crossfadeSeconds}
                  aria-label="Crossfade seconds"
                  className="m3-slider"
                  style={
                    {
                      '--attr-min': 0,
                      '--attr-max': 12,
                      '--control-value': settings.crossfadeSeconds,
                    } as React.CSSProperties
                  }
                  onChange={(e) => onUpdate('crossfadeSeconds', Number(e.target.value))}
                />
              </div>
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Autoplay similar music</strong>
                <span>Continue with YouTube Music radio when queue ends</span>
              </div>
              <M3Switch
                label="Autoplay similar music"
                checked={settings.autoplayRadio}
                onChange={(v) => onUpdate('autoplayRadio', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Remember queue on exit</strong>
                <span>Restore your Up Next queue on reload</span>
              </div>
              <M3Switch
                label="Remember queue on exit"
                checked={settings.rememberQueue}
                onChange={(v) => onUpdate('rememberQueue', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Filter explicit content</strong>
                <span>Hide tracks marked with an explicit (E) tag</span>
              </div>
              <M3Switch
                label="Filter explicit content"
                checked={settings.explicitFilter}
                onChange={(v) => onUpdate('explicitFilter', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Restricted Mode</strong>
                <span>Hide potentially mature songs and videos</span>
              </div>
              <M3Switch
                label="Restricted Mode"
                checked={settings.restrictedMode}
                onChange={(v) => onUpdate('restrictedMode', v)}
              />
            </div>
          </div>
        )}

        {activeCat === 'data' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Audio quality on Wi‑Fi</strong>
                <span>Streaming bitrate on desktop and Wi‑Fi connections</span>
              </div>
              <SegmentedPills
                value={settings.audioQualityWifi}
                onChange={(v) => onUpdate('audioQualityWifi', v)}
                options={[
                  { label: 'Low', value: 'low' },
                  { label: 'Normal', value: 'normal' },
                  { label: 'High', value: 'high' },
                  { label: 'Always High', value: 'always-high' },
                ]}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Audio quality on mobile network</strong>
                <span>Streaming bitrate on cellular connections</span>
              </div>
              <SegmentedPills
                value={settings.audioQualityMobile}
                onChange={(v) => onUpdate('audioQualityMobile', v)}
                options={[
                  { label: 'Low', value: 'low' },
                  { label: 'Normal', value: 'normal' },
                  { label: 'High', value: 'high' },
                  { label: 'Always High', value: 'always-high' },
                ]}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Stream via Wi‑Fi only</strong>
                <span>Prevent cellular data usage during playback</span>
              </div>
              <M3Switch
                label="Stream via Wi-Fi only"
                checked={settings.streamWifiOnly}
                onChange={(v) => onUpdate('streamWifiOnly', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Smart downloads</strong>
                <span>Automatically cache recent likes &amp; mixes (placeholder)</span>
              </div>
              <M3Switch
                label="Smart downloads"
                checked={settings.smartDownloads}
                onChange={(v) => onUpdate('smartDownloads', v)}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Download audio quality</strong>
                <span>Preferred offline cache bitrate</span>
              </div>
              <SegmentedPills
                value={settings.downloadQuality}
                onChange={(v) => onUpdate('downloadQuality', v)}
                options={[
                  { label: 'Low (48 kbps)', value: 'low' },
                  { label: 'Normal (128 kbps)', value: 'normal' },
                  { label: 'High (256 kbps)', value: 'high' },
                ]}
              />
            </div>
          </div>
        )}

        {activeCat === 'recommendations' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Show your liked music from YouTube</strong>
                <span>Include music videos liked on main YouTube in your Library</span>
              </div>
              <M3Switch
                label="Show your liked music from YouTube"
                checked={settings.showYtLikesInYtm}
                onChange={(v) => onUpdate('showYtLikesInYtm', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Improve your recommendations</strong>
                <span>Choose favorite artists to tune Home mixes (placeholder)</span>
              </div>
              <button
                type="button"
                className="ytm-play-all-btn"
                onClick={() => flash('Taste tuner will launch when signed in')}
              >
                Tune taste
              </button>
            </div>
          </div>
        )}

        {activeCat === 'general' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Content location</strong>
                <span>Region used for charts and trending mixes</span>
              </div>
              <SegmentedPills
                value={settings.location}
                onChange={(v) => onUpdate('location', v)}
                options={[
                  { label: 'United States', value: 'United States' },
                  { label: 'India', value: 'India' },
                  { label: 'UK', value: 'United Kingdom' },
                  { label: 'Japan', value: 'Japan' },
                  { label: 'Global', value: 'Global' },
                ]}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Language</strong>
                <span>Interface and lyrics language preference</span>
              </div>
              <SegmentedPills
                value={settings.language}
                onChange={(v) => onUpdate('language', v)}
                options={[
                  { label: 'English', value: 'English' },
                  { label: 'Hindi', value: 'Hindi' },
                  { label: 'Spanish', value: 'Spanish' },
                  { label: 'Japanese', value: 'Japanese' },
                ]}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Double-tap / Arrow seek interval</strong>
                <span>Jump duration when seeking forward or back</span>
              </div>
              <SegmentedPills
                value={settings.doubleTapSeek}
                onChange={(v) => onUpdate('doubleTapSeek', v)}
                options={[
                  { label: '5s', value: 5 },
                  { label: '10s', value: 10 },
                  { label: '15s', value: 15 },
                  { label: '30s', value: 30 },
                ]}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Connected apps &amp; devices</strong>
                <span>Cast targets, Wear OS, and navigation apps (placeholder)</span>
              </div>
              <button
                type="button"
                className="ytm-play-all-btn"
                onClick={() => flash('No external Cast devices detected')}
              >
                Manage
              </button>
            </div>
          </div>
        )}

        {activeCat === 'privacy' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Pause watch history</strong>
                <span>Stop recording played songs to Recently Played</span>
              </div>
              <M3Switch
                label="Pause watch history"
                checked={settings.pauseWatchHistory}
                onChange={(v) => onUpdate('pauseWatchHistory', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Pause search history</strong>
                <span>Keep YouTube Music searches ephemeral</span>
              </div>
              <M3Switch
                label="Pause search history"
                checked={settings.pauseSearchHistory}
                onChange={(v) => onUpdate('pauseSearchHistory', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Transfer playlists from other apps</strong>
                <span>Import playlists from Spotify or Apple Music (placeholder)</span>
              </div>
              <button
                type="button"
                className="ytm-play-all-btn"
                onClick={() => flash('Playlist importer coming soon')}
              >
                Import
              </button>
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Clear local library data</strong>
                <span>Remove saved Recently Played or Liked Songs</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ytm-play-all-btn"
                  onClick={() => {
                    onClearHistory();
                    flash('Playback history cleared');
                  }}
                >
                  <MaterialIcon name="delete" size={15} /> History
                </button>
                <button
                  type="button"
                  className="ytm-play-all-btn"
                  onClick={() => {
                    onClearLikes();
                    flash('Liked songs cleared');
                  }}
                >
                  <MaterialIcon name="delete" size={15} /> Likes
                </button>
              </div>
            </div>
          </div>
        )}

        {activeCat === 'integrations' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Track change notifications</strong>
                <span>Show desktop notification when a new song starts</span>
              </div>
              <M3Switch
                label="Track change notifications"
                checked={settings.desktopNotifications}
                onChange={(v) => onUpdate('desktopNotifications', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Discord Rich Presence</strong>
                <span>Display active track in Discord status (placeholder)</span>
              </div>
              <M3Switch
                label="Discord Rich Presence"
                checked={settings.discordRpc}
                onChange={(v) => onUpdate('discordRpc', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Last.fm Scrobbling</strong>
                <span>Scrobble tracks at 50% playback (placeholder)</span>
              </div>
              <M3Switch
                label="Last.fm Scrobbling"
                checked={settings.lastFmScrobble}
                onChange={(v) => onUpdate('lastFmScrobble', v)}
              />
            </div>
          </div>
        )}

        {activeCat === 'appearance' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Surface theme</strong>
                <span>Switch between Dark Tonal, AMOLED Pure Black, or Light Tonal</span>
              </div>
              <SegmentedPills
                value={settings.themeMode}
                onChange={(v) => onUpdate('themeMode', v)}
                options={[
                  { label: 'Dark Tonal', value: 'dark' },
                  { label: 'AMOLED Black', value: 'amoled' },
                  { label: 'Light Tonal', value: 'light' },
                ]}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Dynamic Album-Art OKLCH Palette</strong>
                <span>Extract dominant colors live from the playing cover</span>
              </div>
              <M3Switch
                label="Dynamic Album-Art OKLCH Palette"
                checked={settings.dynamicColor}
                onChange={(v) => onUpdate('dynamicColor', v)}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Color vibrancy</strong>
                <span>Adjust tonal chroma across cards, rails, and accents</span>
              </div>
              <SegmentedPills
                value={settings.colorVibrancy}
                onChange={(v) => onUpdate('colorVibrancy', v)}
                options={[
                  { label: 'Muted', value: 'muted' },
                  { label: 'Standard', value: 'standard' },
                  { label: 'Expressive', value: 'expressive' },
                ]}
              />
            </div>

            {!settings.dynamicColor && (
              <div className="m3e-seg-item">
                <div className="m3e-seg-info">
                  <strong>Custom Seed Hue ({settings.manualHue}°)</strong>
                  <span>Manual OKLCH primary hue when dynamic color is off</span>
                </div>
                <div style={{ width: 170 }}>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={settings.manualHue}
                    aria-label="Custom Seed Hue"
                    className="m3-slider"
                    style={
                      {
                        '--attr-min': 0,
                        '--attr-max': 359,
                        '--control-value': settings.manualHue,
                      } as React.CSSProperties
                    }
                    onChange={(e) => onUpdate('manualHue', Number(e.target.value))}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {activeCat === 'motion' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Wavy progress indicator</strong>
                <span>Animate the scrubber as an M3E wave while playing</span>
              </div>
              <M3Switch
                label="Wavy progress indicator"
                checked={settings.wavyProgress}
                onChange={(v) => onUpdate('wavyProgress', v)}
              />
            </div>

            <div className="m3e-seg-item is-stacked">
              <div className="m3e-seg-info">
                <strong>Wave amplitude</strong>
                <span>Height of the active progress wave</span>
              </div>
              <SegmentedPills
                value={settings.waveIntensity}
                onChange={(v) => onUpdate('waveIntensity', v)}
                options={[
                  { label: 'Subtle', value: 'subtle' },
                  { label: 'Expressive', value: 'expressive' },
                  { label: 'Bold', value: 'bold' },
                ]}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Morphing Play/Pause button</strong>
                <span>Spring-morph between rounded squircle and circle</span>
              </div>
              <M3Switch
                label="Morphing Play/Pause button"
                checked={settings.morphPlayButton}
                onChange={(v) => onUpdate('morphPlayButton', v)}
              />
            </div>
          </div>
        )}

        {activeCat === 'layout' && (
          <div className="m3e-seg-list">
            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Compact track density</strong>
                <span>Tighter row padding for large playlists</span>
              </div>
              <M3Switch
                label="Compact track density"
                checked={settings.compactDensity}
                onChange={(v) => onUpdate('compactDensity', v)}
              />
            </div>

            <div className="m3e-seg-item">
              <div className="m3e-seg-info">
                <strong>Reset all settings</strong>
                <span>Restore default YouTube Music &amp; VIVI preferences</span>
              </div>
              <button
                type="button"
                className="ytm-play-all-btn"
                onClick={() => {
                  onResetDefaults();
                  flash('Restored default settings');
                }}
              >
                <MaterialIcon name="restart_alt" size={15} /> Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
