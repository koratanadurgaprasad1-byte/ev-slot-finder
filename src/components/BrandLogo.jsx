import React from 'react';
import { Zap } from 'lucide-react';

export function BrandLogo({ dark = false, size = 'md' }) {
  const iconBox = size === 'lg' ? 'h-10 w-10 rounded-xl' : 'h-8 w-8 rounded-lg';
  const iconSize = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';
  const textSize = size === 'lg' ? 'text-xl' : 'text-lg';
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <span
        className={`${iconBox} inline-flex items-center justify-center bg-charcoal-900 shadow-sm ring-1 ring-volt-500/30`}
      >
        <Zap className={`${iconSize} fill-volt-400 text-volt-400`} />
      </span>
      <span className={`${textSize} font-extrabold tracking-tight ${dark ? 'text-white' : 'text-charcoal-900'}`}>
        Volt<span className="text-volt-600">Slot</span>
      </span>
    </span>
  );
}
