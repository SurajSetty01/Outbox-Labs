'use client';

import type { InputHTMLAttributes } from 'react';
import { forwardRef } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  tone?: 'field' | 'line' | 'boxed';
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { tone = 'field', invalid = false, className = '', ...props },
  ref,
) {
  const tones = {
    field: 'h-field rounded-field bg-surface px-5 text-15 text-ink placeholder:text-muted-3',
    line: 'h-9 w-full bg-transparent text-15 text-ink placeholder:text-muted-3',
    boxed:
      'h-7 w-12 rounded-md border border-hairline bg-white px-2 text-center text-13 text-ink placeholder:text-muted-3',
  } as const;

  return (
    <input
      ref={ref}
      className={[
        'w-full outline-none transition-shadow',
        tones[tone],
        invalid ? 'ring-2 ring-[#D14C1A]/40' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
});
