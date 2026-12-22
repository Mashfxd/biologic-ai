import React from 'react';
import { cn } from '@/lib/utils';

export default function Card({ children, className }) {
  return (
    <div
      className={cn(
        'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm transition-colors',
        className
      )}
    >
      {children}
    </div>
  );
}