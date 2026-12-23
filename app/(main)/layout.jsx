"use client";
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Stethoscope,
  TrendingUp,
  Users,
  LogOut,
  Bell,
  Menu,
  X,
  Sun,
  Moon,
  Download,
  ClipboardList,
  BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCalendarDate } from '@/lib/dates.mjs';
import { DATA_CHANGED_EVENT } from '@/lib/realtime-events';

const ALERT_FILTER_TABS = [
  { key: 'ALL', label: 'Todas' },
  { key: 'HEALTH', label: 'Sanidad' },
  { key: 'CULLING', label: 'Saca' },
  { key: 'WEANING', label: 'Destete' },
  { key: 'MATING', label: 'Empadre' },
  { key: 'SELECTION', label: 'Destacadas' },
];

const CATEGORY_BADGES = {
  HEALTH: {
    label: 'Sanidad',
    className:
      'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  CULLING: {
    label: 'Ciclo / Saca',
    className:
      'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
  WEANING: {
    label: 'Destete',
    className:
      'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
  },
  SELECTION: {
    label: 'Selección',
    className:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
  MATING: {
    label: 'Empadre',
    className:
      'bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300',
  },
  FARM: {
    label: 'Granja',
    className:
      'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
  },
};

const SEVERITY_DOT = {
  CRITICAL: 'bg-rose-500',
  WARNING: 'bg-amber-500',
  POSITIVE: 'bg-emerald-500',
  INFO: 'bg-pink-500',
};

const SidebarItem = ({ icon: Icon, label, href, active, onClick }) => (
  <Link
    href={href}
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'flex items-center w-full gap-3 px-3 py-2 text-sm font-medium transition-all duration-150 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950',
      active
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
    )}
  >
    <Icon size={18} aria-hidden="true" focusable="false" />
    <span>{label}</span>
  </Link>
);

export default function DashboardLayout({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [alertFilter, setAlertFilter] = useState('ALL');
  const [alertsPayload, setAlertsPayload] = useState({
    alerts: [],
    counts: { total: 0, critical: 0, warning: 0, positive: 0, info: 0 },
  });
  const [notificationError, setNotificationError] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);

  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const savedTheme = localStorage.getItem('biologic_theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    const shouldUseDark = savedTheme ? savedTheme === 'dark' : prefersDark;

    setIsDarkMode(shouldUseDark);
    document.documentElement.classList.toggle('dark', shouldUseDark);
  }, []);

  const toggleTheme = () => {
    setIsDarkMode((previousValue) => {
      const nextValue = !previousValue;

      document.documentElement.classList.toggle('dark', nextValue);
      localStorage.setItem('biologic_theme', nextValue ? 'dark' : 'light');

      return nextValue;
    });
  };

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setShowNotifications(false);
  }, [pathname]);

  useEffect(() => {
    const loadCurrentUser = async () => {
      try {
        const res = await fetch('/api/users/me');

        if (!res.ok) {
          localStorage.removeItem('biologic_user');
          router.push('/');
          return;
        }

        const data = await res.json();

        setCurrentUser(data.user);
        localStorage.setItem('biologic_user', JSON.stringify(data.user));
      } catch (error) {
        console.error('Error al validar sesión:', error);
        localStorage.removeItem('biologic_user');
        router.push('/');
      }
    };

    loadCurrentUser();
  }, [router]);

  const loadNotifications = useCallback(async (signal) => {
    setNotificationError(false);
    try {
      const res = await fetch('/api/notifications', {
        signal,
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('No se pudieron cargar las alertas');
      const data = await res.json();
      setAlertsPayload({
        alerts: Array.isArray(data.alerts) ? data.alerts : [],
        counts: data.counts || {
          total: 0,
          critical: 0,
          warning: 0,
          positive: 0,
          info: 0,
        },
      });
    } catch (error) {
      if (error?.name !== 'AbortError') {
        setNotificationError(true);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadNotifications(controller.signal);

    const handleDataChanged = () => {
      loadNotifications();
    };

    const handleWindowFocus = () => {
      loadNotifications();
    };

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadNotifications();
      }
    }, 30000);

    window.addEventListener(DATA_CHANGED_EVENT, handleDataChanged);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      controller.abort();
      clearInterval(intervalId);
      window.removeEventListener(DATA_CHANGED_EVENT, handleDataChanged);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [pathname, loadNotifications]);

  const handleToggleNotifications = () => {
    const nextOpen = !showNotifications;
    setShowNotifications(nextOpen);
    if (nextOpen) {
      loadNotifications();
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/users/logout', { method: 'POST' });
    } catch (error) {
      console.error('Error al cerrar sesión', error);
    } finally {
      localStorage.removeItem('biologic_user');
      try {
        sessionStorage.removeItem('biologic_welcome_seen');
      } catch {
        // Ignore storage errors
      }
      router.push('/');
    }
  };

  const handleReport = () => {
    window.print();
  };

  if (!currentUser) return null;

  const totalAlerts = alertsPayload.counts?.total || 0;
  const criticalAlerts = alertsPayload.counts?.critical || 0;
  const filteredAlerts =
    alertFilter === 'ALL'
      ? alertsPayload.alerts
      : alertsPayload.alerts.filter((item) => item.category === alertFilter);

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900 font-sans overflow-hidden transition-colors duration-300">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:bg-white focus:text-slate-900 focus:px-4 focus:py-2 focus:rounded-lg focus:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        Saltar al contenido principal
      </a>

      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside
        id="sidebar-principal"
        aria-label="Navegación principal"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0',
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="p-6 flex items-center justify-between lg:justify-start gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="Logo BioLogic AI"
              className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shadow-sm shrink-0"
            />
            <span className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">
              BioLogic AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Cerrar menú"
            className="lg:hidden text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 p-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X size={20} aria-hidden="true" focusable="false" />
          </button>
        </div>

        <nav
          aria-label="Menú principal"
          className="flex-1 px-4 space-y-1 overflow-y-auto pb-4 print:hidden"
        >
          <SidebarItem
            href="/dashboard"
            icon={LayoutDashboard}
            label="Dashboard"
            active={pathname === '/dashboard'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <SidebarItem
            href="/animals"
            icon={ClipboardList}
            label="Inventario"
            active={pathname === '/animals'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <SidebarItem
            href="/production"
            icon={BarChart3}
            label="Producción"
            active={pathname === '/production'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <SidebarItem
            href="/feeding"
            icon={Calendar}
            label="Alimentación"
            active={pathname === '/feeding'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <SidebarItem
            href="/health"
            icon={Stethoscope}
            label="Salud Animal"
            active={pathname === '/health'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <SidebarItem
            href="/growth"
            icon={TrendingUp}
            label="Crecimiento"
            active={pathname === '/growth'}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          {currentUser.role === 'ADMIN' && (
            <SidebarItem
              href="/users"
              icon={Users}
              label="Usuarios y Roles"
              active={pathname === '/users'}
              onClick={() => setIsMobileMenuOpen(false)}
            />
          )}
        </nav>

        <div className="p-4 mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 print:hidden">
          <div className="flex items-center p-2 gap-3 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
              {currentUser.username[0].toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-slate-800 dark:text-white truncate">
                {currentUser.username}
              </p>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 uppercase font-bold">
                {currentUser.role === 'ADMIN' ? 'Administrador' : 'Operador'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 flex items-center w-full gap-2 px-3 py-1.5 text-[10px] font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-all uppercase"
          >
            <LogOut size={14} /> Salir
          </button>
        </div>
      </aside>

      <main
        id="contenido-principal"
        className="flex-1 flex flex-col overflow-hidden w-full relative"
      >
        <header className="h-16 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 shrink-0 print:hidden transition-colors duration-300">
          <div className="flex items-center gap-2 lg:gap-4 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Abrir menú"
              aria-expanded={isMobileMenuOpen}
              aria-controls="sidebar-principal"
              className="p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Menu size={24} aria-hidden="true" focusable="false" />
            </button>
          </div>

          <div className="flex items-center gap-2 lg:gap-4 relative">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-pressed={isDarkMode}
              className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {isDarkMode ? (
                <Sun size={20} className="text-amber-400" aria-hidden="true" focusable="false" />
              ) : (
                <Moon size={20} aria-hidden="true" focusable="false" />
              )}
            </button>

            <button
              type="button"
              onClick={handleReport}
              className="hidden md:flex items-center gap-2 bg-emerald-600 text-white text-[11px] font-bold px-4 py-2 rounded-md hover:bg-emerald-700 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <Download size={14} aria-hidden="true" focusable="false" />
              Imprimir Reporte
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={handleToggleNotifications}
                aria-label={`Ver alertas del sistema. ${totalAlerts} alertas activas`}
                aria-expanded={showNotifications}
                aria-controls="panel-notificaciones"
                className="p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg relative transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <Bell size={20} aria-hidden="true" focusable="false" />
                {!notificationError && totalAlerts > 0 && (
                  <span
                    className={cn(
                      'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white rounded-full flex items-center justify-center shadow-sm',
                      criticalAlerts > 0 ? 'bg-rose-500 animate-pulse' : 'bg-emerald-600'
                    )}
                  >
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>

              {showNotifications && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowNotifications(false)}
                  />

                  <div
                    id="panel-notificaciones"
                    role="region"
                    aria-label="Centro de alertas del sistema"
                    className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden"
                  >
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/60 dark:bg-slate-950/60">
                      <div>
                        <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                          Alertas del Sistema
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            En vivo
                          </span>
                        </h4>
                      </div>
                      <span
                        className={cn(
                          'text-[10px] px-2 py-0.5 rounded-full font-bold',
                          criticalAlerts > 0
                            ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        )}
                      >
                        {notificationError ? 'Sin conexión' : `${totalAlerts} activas`}
                      </span>
                    </div>

                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex gap-1.5 overflow-x-auto">
                      {ALERT_FILTER_TABS.map((tab) => {
                        const count =
                          tab.key === 'ALL'
                            ? totalAlerts
                            : alertsPayload.counts?.byCategory?.[tab.key] || 0;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setAlertFilter(tab.key)}
                            className={cn(
                              'px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors',
                              alertFilter === tab.key
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            )}
                          >
                            {tab.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notificationError ? (
                        <p className="p-4 text-xs text-slate-600 dark:text-slate-300">
                          No se pudieron cargar las alertas. Vuelve a abrir el panel para reintentar.
                        </p>
                      ) : filteredAlerts.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          Sin alertas activas en esta categoría.
                        </p>
                      ) : (
                        filteredAlerts.map((alert) => {
                          const cat = CATEGORY_BADGES[alert.category] || {
                            label: alert.category,
                            className:
                              'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                          };
                          return (
                            <Link
                              key={alert.id}
                              href={alert.href || '/dashboard'}
                              onClick={() => setShowNotifications(false)}
                              className="block p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={cn(
                                    'w-2 h-2 mt-1.5 rounded-full shrink-0',
                                    SEVERITY_DOT[alert.severity] || 'bg-slate-400'
                                  )}
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <span
                                      className={cn(
                                        'text-[9px] font-bold uppercase px-1.5 py-0.5 rounded',
                                        cat.className
                                      )}
                                    >
                                      {cat.label}
                                    </span>
                                    {alert.date && (
                                      <time
                                        className="text-[10px] text-slate-400 dark:text-slate-500"
                                        dateTime={alert.date}
                                      >
                                        {formatCalendarDate(alert.date)}
                                      </time>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                                    {alert.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                    {alert.description}
                                  </p>
                                </div>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-[#F8FAFC] dark:bg-slate-900 transition-colors duration-300">
          {children}
        </div>
      </main>
    </div>
  );
}
