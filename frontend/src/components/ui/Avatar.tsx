'use client';

import { useState } from 'react';
import { initialOf } from '@/lib/format';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}

export function Avatar({ name, src, size = 40, className = '' }: AvatarProps) {
  // Google avatar URLs expire, so fall back to a monogram.
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(src) && !broken;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${
        showImage ? 'bg-surface' : 'bg-brand'
      } ${className}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src ?? ''}
          alt=""
          width={size}
          height={size}
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span
          className="font-semibold leading-none text-white"
          style={{ fontSize: Math.round(size * 0.42) }}
        >
          {initialOf(name)}
        </span>
      )}
    </span>
  );
}
