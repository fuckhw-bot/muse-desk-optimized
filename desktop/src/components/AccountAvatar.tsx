import React, { useEffect, useState } from 'react';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';
import type { AccentColorKey } from '../types';

/**
 * Account avatar with a real fallback: a synced avatar URL can expire
 * (CDN signed links), and a broken-image glyph must never be the
 * account's face. On load error we fall back to the default avatar.
 */
export const AccountAvatar: React.FC<{
  avatarUrl?: string;
  color: AccentColorKey;
  size: number;
  alt?: string;
  className?: string;
}> = ({ avatarUrl, color, size, alt = '', className = 'rounded-[6px]' }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (!avatarUrl || failed) {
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
