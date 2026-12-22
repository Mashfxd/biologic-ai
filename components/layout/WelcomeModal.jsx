"use client";
import React, { useState, useEffect } from 'react';
import { X, ArrowRight } from 'lucide-react';

const WELCOME_SESSION_KEY = 'biologic_welcome_seen';

export default function WelcomeModal({ user, stats }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    try {
      const alreadySeen = sessionStorage.getItem(WELCOME_SESSION_KEY);
      if (!alreadySeen) {
        setIsOpen(true);
      }
    } catch {
      setIsOpen(true);
    }
  }, [user]);

  const handleClose = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  if (!isOpen || !user) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-[100] flex items-center justify-center p-4 animate-in fade-in duration-300"
      role="presentation"
    >
      <div
        className="bg-white dark:bg-slate-950 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-300"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-modal-title"
      >
        <div className="relative h-32 bg-emerald-600 flex items-center justify-center">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar resumen de bienvenida"
            className="absolute top-4 right-4 p-2 bg-white/20 hover:bg-white/40 text-white rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X size={20} aria-hidden="true" focusable="false" />
          </button>
          <img src="/logo.jpg" alt="Logo BioLogic AI" className="h-20 rounded-xl drop-shadow-lg" />
        </div>
        <div className="p-8">
          <div className="text-center mb-8">
            <h2
              id="welcome-modal-title"
              className="text-2xl font-black text-slate-800 dark:text-white"
            >
              ¡Hola, {user.username}!
            </h2>
            <p className="text-slate-500 dark:text-slate-400 font-medium">
              Resumen actual de la granja para hoy.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {stats?.totalAnimals ?? 0}
              </p>
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                Población Activa
              </span>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {stats?.sickAnimals ?? 0}
              </p>
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                En Tratamiento
              </span>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400">
                {stats?.alerts ?? 0}
              </p>
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                Alertas Recientes
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl flex items-center justify-center gap-3 hover:gap-5 transition-all group focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            Continuar al Dashboard{' '}
            <ArrowRight
              size={20}
              aria-hidden="true"
              className="group-hover:translate-x-1 transition-transform"
            />
          </button>
        </div>
      </div>
    </div>
  );
}