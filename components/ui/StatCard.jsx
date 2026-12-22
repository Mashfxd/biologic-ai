import React from 'react';
import Card from './Card';
import { cn } from '@/lib/utils';

export default function StatCard({ icon: Icon, label, value, trend, color = 'bg-emerald-500' }) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">
          {label}
        </p>
        {Icon && (
          <div
            className={cn(
              'w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0',
              color
            )}
          >
            <Icon size={14} aria-hidden="true" focusable="false" />
          </div>
        )}
      </div>
      <div className="flex items-center justify-between mt-1 gap-2">
        <h3 className="text-2xl font-bold text-slate-800 dark:text-white truncate">
          {value}
        </h3>
        {trend && (
          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded shrink-0">
            {trend}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className={cn('w-1.5 h-1.5 rounded-full', color)} />
        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
          Actualizado ahora
        </p>
      </div>
    </Card>
  );
}