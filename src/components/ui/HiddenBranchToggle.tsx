'use client';

import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface HiddenBranchToggleProps {
  canToggle: boolean;
  showHidden: boolean;
  onToggle: () => void;
}

/** Tombol khusus superuser untuk menampilkan branch internal (GA). */
export default function HiddenBranchToggle({
  canToggle,
  showHidden,
  onToggle,
}: HiddenBranchToggleProps) {
  if (!canToggle) return null;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={showHidden}
      title={
        showHidden
          ? 'Sembunyikan branch internal (GA) dari tampilan ini'
          : 'Tampilkan branch internal (GA) di tampilan ini'
      }
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors shadow-2xs cursor-pointer ${
        showHidden
          ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1e1f20] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      {showHidden ? (
        <EyeOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
      ) : (
        <Eye className="h-3.5 w-3.5 text-[#0b57d0] dark:text-[#a8c7fa]" />
      )}
      <span>{showHidden ? 'Sembunyikan GA' : 'Tampilkan GA'}</span>
    </button>
  );
}