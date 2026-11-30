import { useEffect, useState } from 'react';

interface ResilientImageProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  fallbackIcon?: string;
  className?: string;
  aspectClass?: string;
}

export function ResilientImage({
  src,
  fallbackSrc,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  fallbackIcon = 'deployed_code',
  className = '',
  aspectClass = 'aspect-video',
}: ResilientImageProps) {
  const [activeSrc, setActiveSrc] = useState(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setActiveSrc(src);
    setFailed(false);
  }, [src]);

  function handleError() {
    if (fallbackSrc && activeSrc !== fallbackSrc) {
      setActiveSrc(fallbackSrc);
      return;
    }
    setFailed(true);
  }

  if (!activeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full ${aspectClass} bg-light-surface-container flex flex-col items-center justify-center gap-gutter-sm px-gutter-lg text-center ${className}`}
      >
        <div className="w-11 h-11 rounded bg-light-primary/10 text-light-primary flex items-center justify-center">
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            {fallbackIcon}
          </span>
        </div>
        <div className="flex flex-col gap-0.5 max-w-xs">
          <span className="font-headline text-title-md text-light-on-surface truncate">
            {fallbackTitle}
          </span>
          {fallbackSubtitle ? (
            <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
              {fallbackSubtitle}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={`w-full ${aspectClass} object-cover ${className}`}
    />
  );
}
