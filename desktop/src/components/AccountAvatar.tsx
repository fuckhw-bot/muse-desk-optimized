import React, { useEffect, useState } from 'react';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import { PlatformIcon } from './PlatformIcon';
import {
  PLATFORM_HOME_URL, platformDefinition,
  type AccentColorKey, type AccountPlatform,
} from '../types';

/**
 * Account avatar with a real fallback chain: imported/synced identity
 * avatar -> platform's own site icon -> colored platform-icon tile
 * (Muse keeps its default avatar). A broken-image glyph or another
 * platform's face must never be the account's face.
 */
export const AccountAvatar: React.FC<{
  avatarUrl?: string;
  platform?: AccountPlatform;
  color: AccentColorKey;
  size: number;
  alt?: string;
  className?: string;
}> = ({ avatarUrl, platform, color, size, alt = '', className = 'rounded-[6px]' }) => {
  const [failed, setFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [avatarUrl]);
  useEffect(() => { setIconFailed(false); }, [platform]);

  if (!avatarUrl || failed) {
    if (platform && platform !== 'custom' && !iconFailed) {
      const host = new URL(PLATFORM_HOME_URL[platform]).hostname;
      return (
        <img
          src={`https://${host}/apple-touch-icon.png`}
          alt={alt}
          width={size}
          height={size}
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.src.endsWith('/favicon.ico')) img.src = `https://${host}/favicon.ico`;
            else setIconFailed(true);
          }}
          className={`${className} object-cover bg-[var(--wf-well)] shrink-0`}
          style={{ width: size, height: size }}
        />
      );
    }
    if (platform && platform !== 'muse') {
      return (
        <span
          role="img" aria-label={alt}
          className={`${className} shrink-0 inline-flex items-center justify-center text-white`}
          style={{
            width: size, height: size,
            backgroundColor: platformDefinition(platform).color,
          }}
        >
          <PlatformIcon platform={platform} className="w-[55%] h-[55%]" />
        </span>
      );
    }
    return <DefaultMuseAvatar color={color} size={size} className={className} />;
  }
  return (
    <img
      src={avatarUrl}
      alt={alt}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-[var(--wf-well)] shrink-0`}
      style={{ width: size, height: size }}
    />
  );
};
