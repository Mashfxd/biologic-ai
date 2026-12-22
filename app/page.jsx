"use client";
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sun, Moon, AlertCircle, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import Card from '@/components/ui/Card';

export default function LoginPage() {
  const router = useRouter();

  const [isDarkMode, setIsDarkMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem('biologic_theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldUseDark = savedTheme ? savedTheme === 'dark' : prefersDark;

    setIsDarkMode(shouldUseDark);
    document.documentElement.classList.toggle('dark', shouldUseDark);
  }, []);

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      const nextValue = !prev;
      document.documentElement.classList.toggle('dark', nextValue);
      localStorage.setItem('biologic_theme', nextValue ? 'dark' : 'light');
      return nextValue;
    });
  };

  useEffect(() => {
    const savedUser = localStorage.getItem('biologic_user');
    if (!savedUser) return;

    fetch('/api/users/me')
      .then((res) => {
        if (res.ok) {
          router.push('/dashboard');
        } else {
          localStorage.removeItem('biologic_user');
        }
      })
      .catch(() => {
        localStorage.removeItem('biologic_user');
      });
  }, [router]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    const formData = new FormData(e.target);
    const username = formData.get('username');
    const password = formData.get('password');

    try {
      const res = await fetch('/api/users/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        localStorage.setItem('biologic_user', JSON.stringify(data.user));
        router.push('/dashboard');
      } else {
        setErrorMsg(data.error || 'Credenciales inválidas.');
      }
    } catch (error) {
      console.error(error);
      setErrorMsg('Error de conexión con el servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-900 font-sans transition-colors duration-300">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        aria-pressed={isDarkMode}
        className="absolute top-6 right-6 p-3 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {isDarkMode ? (
          <Sun size={24} className="text-amber-400" aria-hidden="true" focusable="false" />
        ) : (
          <Moon size={24} aria-hidden="true" focusable="false" />
        )}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md px-4"
      >
        <Card className="shadow-2xl dark:bg-slate-950 dark:border-slate-800 transition-colors">
          <div className="flex flex-col items-center gap-2 mb-8">
            <div className="mb-4">
              <img
                src="/logo.jpg"
                alt="Logo BioLogic AI"
                className="h-32 w-32 object-contain drop-shadow-sm mx-auto rounded-2xl"
              />
            </div>

            <h1 className="text-3xl font-bold text-slate-800 dark:text-white tracking-tight">
              BioLogic AI
            </h1>
            <p className="text-slate-500 dark:text-slate-400 font-medium italic">
              Gestión Animal Inteligente
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="username"
                className="block mb-1 text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                Usuario
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-medium placeholder-slate-400"
                placeholder="admin"
                required
              />
            </div>
            <div>
              <label
                htmlFor="password"
                className="block mb-1 text-sm font-semibold text-slate-700 dark:text-slate-300"
              >
                Contraseña
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-medium placeholder-slate-400"
                placeholder="••••••••"
                required
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 mt-4 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-lg shadow-emerald-200 dark:shadow-none active:scale-[0.98] flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  Validando acceso...
                </>
              ) : (
                'Acceder al Sistema'
              )}
            </button>
          </form>
        </Card>
      </motion.div>
    </main>
  );
}