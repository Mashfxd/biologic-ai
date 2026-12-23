"use client";
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

import WelcomeModal from '@/components/layout/WelcomeModal';
import Card from '@/components/ui/Card';
import StatCard from '@/components/ui/StatCard';

import {
  PawPrint,
  Activity,
  Weight,
  TrendingUp,
  Cpu,
  Loader2,
  AlertCircle,
  Sparkles,
  Heart,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCalendarDate } from '@/lib/dates.mjs';
import { DATA_CHANGED_EVENT } from '@/lib/realtime-events';

const ALERT_STYLE_BY_SEVERITY = {
  CRITICAL:
    'bg-rose-50 dark:bg-rose-900/15 border-rose-200 dark:border-rose-900/40 text-rose-800 dark:text-rose-200',
  WARNING:
    'bg-amber-50 dark:bg-amber-900/15 border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-200',
  POSITIVE:
    'bg-emerald-50 dark:bg-emerald-900/15 border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-200',
  INFO: 'bg-pink-50 dark:bg-pink-900/15 border-pink-200 dark:border-pink-900/40 text-pink-800 dark:text-pink-200',
};

const ALERT_DOT_BY_SEVERITY = {
  CRITICAL: 'bg-rose-500 animate-pulse',
  WARNING: 'bg-amber-500',
  POSITIVE: 'bg-emerald-500',
  INFO: 'bg-pink-500',
};

export default function DashboardPage() {
  const [metrics, setMetrics] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiSource, setAiSource] = useState(null);
  const [aiError, setAiError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const fetchMetrics = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);

    try {
      const res = await fetch('/api/metrics', { cache: 'no-store' });

      if (res.ok) {
        const data = await res.json();
        setMetrics(data);
      } else if (!silent) {
        setMetrics(null);
      }
    } catch (error) {
      console.error('Error cargando dashboard:', error);
      if (!silent) setMetrics(null);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMetrics();

    const savedUser = localStorage.getItem('biologic_user');
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem('biologic_user');
      }
    }

    const handleDataChanged = () => fetchMetrics({ silent: true });
    window.addEventListener(DATA_CHANGED_EVENT, handleDataChanged);

    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, handleDataChanged);
    };
  }, [fetchMetrics]);

  const handleAiAnalysis = async () => {
    if (!metrics || isAnalyzing) return;

    setIsAnalyzing(true);
    setAiError('');

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.analysis) {
        setAiAnalysis(data.analysis);
        setAiSource(data.source || 'gemini');
        return;
      }

      setAiError(
        data?.error || 'No se pudo generar el análisis zootécnico en este momento.'
      );
    } catch (error) {
      console.error('Error al solicitar análisis IA:', error);
      setAiError('Error de conexión al solicitar el análisis zootécnico.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mb-4" />
        <p className="font-medium">Calculando métricas zootécnicas...</p>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
        <h2 className="text-lg font-bold text-slate-800 dark:text-white">
          No se pudieron cargar las métricas
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Revisa la API de métricas o vuelve a intentarlo.
        </p>
        <button
          type="button"
          onClick={() => fetchMetrics()}
          className="mt-4 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const growthSeries = Array.isArray(metrics.evolucionPesoMensual)
    ? metrics.evolucionPesoMensual
    : [];
  const maxAvgWeight = growthSeries.reduce(
    (max, item) => Math.max(max, Number(item.avgWeight || 0)),
    0
  );

  const systemAlerts = metrics.alertasSistema?.alerts || [];
  const alertSummary = metrics.alertasSistema?.summary || {};
  const totalSystemAlerts = metrics.alertasSistema?.counts?.total || 0;

  return (
    <div className="grid gap-4 md:gap-6 animate-in fade-in duration-500">
      <WelcomeModal
        user={currentUser}
        stats={{
          totalAnimals: metrics.poblacionActiva,
          sickAnimals: metrics.animalesEnfermos,
          alerts: totalSystemAlerts,
        }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-6">
        <StatCard
          icon={PawPrint}
          label="Población Activa"
          value={metrics.poblacionActiva}
          color="bg-emerald-500"
          trend="Real"
        />
        <StatCard
          icon={Activity}
          label="Animales en Tratamiento"
          value={metrics.animalesEnfermos}
          color="bg-rose-500"
          trend={`Morbilidad ${metrics.tasaMorbilidad}%`}
        />
        <StatCard
          icon={Weight}
          label="Peso Promedio Actual"
          value={`${metrics.pesoPromedioActual} g`}
          color="bg-amber-500"
        />
        <StatCard
          icon={TrendingUp}
          label="Total Nacimientos"
          value={metrics.produccion.totalCrias}
          color="bg-purple-500"
        />
        <StatCard
          icon={Activity}
          label="ICA"
          value={metrics.eficiencia?.indiceConversionAlimenticia ?? 'Sin datos'}
          color="bg-cyan-500"
          trend="kg alim. / kg gan."
        />
      </div>

      {/* Resumen operativo en tiempo real de empadre, selección y saca */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <Link
          href="/animals"
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-pink-300 dark:hover:border-pink-700 transition-colors flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Aptos Buen Empadre
            </p>
            <p className="text-xl font-black text-pink-600 dark:text-pink-400">
              {alertSummary.matingReadyCount ?? 0}
            </p>
          </div>
          <Heart size={20} className="text-pink-500 shrink-0" />
        </Link>

        <Link
          href="/production"
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Madres Destacadas
            </p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400">
              {alertSummary.eliteMothersCount ?? 0}
            </p>
          </div>
          <Sparkles size={20} className="text-emerald-500 shrink-0" />
        </Link>

        <Link
          href="/animals"
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Evaluar Saca / Ciclo
            </p>
            <p className="text-xl font-black text-amber-600 dark:text-amber-400">
              {(alertSummary.cycleCompleteCullCount ?? 0) +
                (alertSummary.earlyCullCandidatesCount ?? 0) +
                (alertSummary.approachingEndCycleCount ?? 0)}
            </p>
          </div>
          <AlertCircle size={20} className="text-amber-500 shrink-0" />
        </Link>

        <Link
          href="/production"
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-700 transition-colors flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
              Destetes Pendientes
            </p>
            <p className="text-xl font-black text-orange-600 dark:text-orange-400">
              {alertSummary.pendingWeaningsCount ?? 0}
            </p>
          </div>
          <Clock size={20} className="text-orange-500 shrink-0" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6">
        <Card className="lg:col-span-8 flex flex-col p-4 md:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-2">
            <div>
              <h4 className="font-bold text-slate-800 dark:text-white">
                Evolución Mensual de Peso Promedio
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Datos reales calculados desde la bitácora de pesajes (últimos 6 meses)
              </p>
            </div>
            {maxAvgWeight > 0 && (
              <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2.5 py-1 rounded-md">
                Máx: {maxAvgWeight} g
              </span>
            )}
          </div>

          {growthSeries.length > 0 ? (
            <div className="flex-1 min-h-[240px] flex flex-col justify-end">
              <div className="h-[200px] flex items-end justify-around gap-3 border-b border-slate-100 dark:border-slate-800 px-2 pb-1">
                {growthSeries.map((point) => {
                  const barPx =
                    maxAvgWeight > 0
                      ? Math.max(16, Math.round((point.avgWeight / maxAvgWeight) * 165))
                      : 16;

                  return (
                    <div
                      key={point.key}
                      className="flex-1 max-w-[72px] h-full flex flex-col items-center justify-end gap-1.5 group"
                    >
                      <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300">
                        {point.avgWeight}g
                      </span>
                      <div
                        style={{ height: `${barPx}px` }}
                        title={`${point.label}: ${point.avgWeight} g (${point.samples} pesajes)`}
                        className="w-full rounded-t-md bg-emerald-500/90 dark:bg-emerald-500/80 group-hover:bg-emerald-600 dark:group-hover:bg-emerald-400 transition-all"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-around gap-3 pt-2 px-2">
                {growthSeries.map((point) => (
                  <div
                    key={point.key}
                    className="flex-1 max-w-[72px] text-center"
                  >
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {point.label}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500">
                      {point.samples} {point.samples === 1 ? 'pesaje' : 'pesajes'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              <Weight className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Aún no hay pesajes registrados para graficar
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Registra animales o añade pesajes en el módulo de Crecimiento para ver la curva real.
              </p>
            </div>
          )}
        </Card>

        <div className="lg:col-span-4 space-y-4 md:gap-6">
          <div className="bg-slate-900 text-white p-5 md:p-6 rounded-xl shadow-lg relative border border-slate-800 hover:border-emerald-500/30 transition-colors">
            <div className="relative z-10">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 bg-emerald-500/20 text-emerald-400 rounded-md flex items-center justify-center">
                    <Cpu size={14} />
                  </div>
                  <p className="text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                    BioLogic IA Activa
                  </p>
                </div>
                {aiSource && (
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {aiSource === 'gemini' ? 'Gemini' : 'Reglas'}
                  </span>
                )}
              </div>

              {aiError && (
                <div
                  role="alert"
                  className="mb-3 p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2"
                >
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}

              <div className="text-xs text-emerald-50/80 leading-relaxed mb-6 italic min-h-[60px]">
                {aiAnalysis ||
                  'Pulsa para analizar el rendimiento zootécnico en tiempo real basado en la base de datos.'}
              </div>
              <button
                type="button"
                onClick={handleAiAnalysis}
                disabled={isAnalyzing}
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 text-white text-[10px] font-bold py-3 px-6 rounded-lg hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed transition-all uppercase focus-visible:ring-2 focus-visible:ring-emerald-400 outline-none"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Analizando con IA...
                  </>
                ) : (
                  'Analizar Producción'
                )}
              </button>
            </div>
          </div>

          <Card className="p-4 md:p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-widest">
                Alertas en Tiempo Real
              </h4>
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                {totalSystemAlerts} activas
              </span>
            </div>
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {systemAlerts.length > 0 ? (
                systemAlerts.slice(0, 8).map((alerta) => (
                  <Link
                    key={alerta.id}
                    href={alerta.href || '/dashboard'}
                    className={cn(
                      'flex items-start gap-3 p-3 rounded-lg border transition-opacity hover:opacity-90',
                      ALERT_STYLE_BY_SEVERITY[alerta.severity] ||
                        ALERT_STYLE_BY_SEVERITY.INFO
                    )}
                  >
                    <div
                      className={cn(
                        'w-2 h-2 mt-1.5 rounded-full shrink-0',
                        ALERT_DOT_BY_SEVERITY[alerta.severity] || 'bg-slate-400'
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold leading-snug">
                        {alerta.title}
                      </p>
                      <p className="text-[10px] opacity-85 font-medium mt-0.5 leading-snug">
                        {alerta.description}
                      </p>
                      {alerta.date && (
                        <p className="text-[9px] opacity-70 mt-1">
                          {formatCalendarDate(alerta.date)}
                        </p>
                      )}
                    </div>
                  </Link>
                ))
              ) : (
                <div className="p-4 text-center rounded-lg border border-emerald-100 dark:border-emerald-900/30 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  Sin alertas críticas ni pendientes en la granja.
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
