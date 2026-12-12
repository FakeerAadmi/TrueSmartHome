import React, { useEffect, useState } from 'react';

interface AlbumArtProps {
  thumbnail?: string;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

function toProxiedThumb(url?: string): string {
  if (!url) return '';
  if (
    url.startsWith('https://yt3.googleusercontent.com/') ||
    url.startsWith('https://lh3.googleusercontent.com/') ||
    url.startsWith('https://i.ytimg.com/')
  ) {
    return `/api/ytm/thumb?url=${encodeURIComponent(url)}`;
  }
  return url;
}

export const AlbumArt: React.FC<AlbumArtProps> = ({
  thumbnail,
  title = 'Album art',
  className = '',
  style,
}) => {
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [thumbnail]);

  const src = toProxiedThumb(thumbnail);

  if (src && !errored) {
    return (
      <img
        src={src}
        alt={title}
        className={className}
        loading="lazy"
        onError={() => setErrored(true)}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          ...style,
        }}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      style={{ display: 'block', width: '100%', height: '100%', ...style }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ytm-fallback-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--md-primary)" />
          <stop offset="100%" stopColor="var(--md-tertiary)" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#ytm-fallback-grad)" opacity="0.85" />
      <circle cx="100" cy="100" r="46" fill="var(--md-surface)" opacity="0.45" />
      <circle cx="100" cy="100" r="14" fill="var(--md-on-primary)" />
    </svg>
  );
};
