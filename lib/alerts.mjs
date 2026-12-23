import {
  diffCalendarDays,
  formatCalendarDate,
  getTodayCalendarDateUTC,
  toCalendarDateUTC,
} from './dates.mjs';
import {
  evaluateAnimalMatingEligibility,
  TARGET_MAX_BIRTHS,
} from './species-config.mjs';

const SEVERITY_RANK = {
  CRITICAL: 0,
  WARNING: 1,
  POSITIVE: 2,
  INFO: 3,
};

/**
 * Pure domain builder for unified, real-time system alerts across all farm modules.
 * Categories: HEALTH, CULLING, WEANING, SELECTION, MATING, FARM
 */
export function buildSystemAlerts({
  animals = [],
  sickHealthLogsByAnimal = new Map(),
  reproductionLogs = [],
  metrics = null,
  today = getTodayCalendarDateUTC(),
}) {
  const todayUTC = toCalendarDateUTC(today);
  const alerts = [];

  const logsByMother = new Map();
  for (const log of reproductionLogs) {
    if (!logsByMother.has(log.motherId)) {
      logsByMother.set(log.motherId, []);
    }
    logsByMother.get(log.motherId).push(log);
  }

  const summary = {
    activeSickCount: 0,
    matingReadyCount: 0,
    eliteMothersCount: 0,
    earlyCullCandidatesCount: 0,
    approachingEndCycleCount: 0,
    cycleCompleteCullCount: 0,
    lactationRestCount: 0,
    pendingWeaningsCount: 0,
  };

  for (const animal of animals) {
    if (animal.status === 'SOLD' || animal.status === 'DECEASED') {
      continue;
    }

    // 1. Active health alerts (ONLY currently SICK animals)
    if (animal.status === 'SICK') {
      summary.activeSickCount += 1;
      const latestLog = sickHealthLogsByAnimal.get(animal.id);
      alerts.push({
        id: `health-${animal.id}`,
        category: 'HEALTH',
        severity: 'CRITICAL',
        title: `En tratamiento: ${animal.name}`,
        description: latestLog
          ? `${latestLog.diagnostic} · Tratamiento: ${latestLog.treatment}`
          : 'Marcado como enfermo / en tratamiento sin nota clínica reciente.',
        date: latestLog?.date || animal.updatedAt || todayUTC.toISOString(),
        href: '/health',
        animalId: animal.id,
        animalName: animal.name,
      });
    }

    const motherLogs =
      animal.gender === 'HEMBRA' ? logsByMother.get(animal.id) || [] : [];
    const matingEval = evaluateAnimalMatingEligibility(
      animal,
      motherLogs,
      todayUTC
    );
    const maternal = matingEval.maternal;

    // 2. Maternal selection, early culling, and 5-birth cycle alerts (females)
    if (animal.gender === 'HEMBRA' && maternal) {
      if (maternal.inLactationRest) {
        summary.lactationRestCount += 1;
      }

      if (maternal.status === 'CYCLE_COMPLETE') {
        summary.cycleCompleteCullCount += 1;
        alerts.push({
          id: `cull-cycle-${animal.id}`,
          category: 'CULLING',
          severity: 'CRITICAL',
          title: `Fin de ciclo (${maternal.partosCount}/${TARGET_MAX_BIRTHS} partos): ${animal.name}`,
          description: maternal.isElite
            ? `Completó ciclo con excelente desempeño (prom. ${maternal.avgBornAlive} crías · ${maternal.avgBirthWeight} g). Reservar últimas crías y programar saca.`
            : `Completó ${maternal.partosCount} partos (prom. ${maternal.avgBornAlive} crías vivas · ${maternal.avgBirthWeight} g). Programar saca / descarte.`,
          date: maternal.lastBirthDate || todayUTC.toISOString(),
          href: '/animals',
          animalId: animal.id,
          animalName: animal.name,
        });
      } else if (maternal.status === 'EARLY_CULL') {
        summary.earlyCullCandidatesCount += 1;
        alerts.push({
          id: `cull-early-${animal.id}`,
          category: 'CULLING',
          severity: 'WARNING',
          title: `Saca anticipada (${maternal.partosCount}/${TARGET_MAX_BIRTHS} partos): ${animal.name}`,
          description: `Bajo desempeño antes del parto 5 (prom. ${maternal.avgBornAlive} crías vivas · ${maternal.avgBirthWeight} g · ${maternal.survivalRate}% superv.). No priorizar empadre.`,
          date: maternal.lastBirthDate || todayUTC.toISOString(),
          href: '/animals',
          animalId: animal.id,
          animalName: animal.name,
        });
      } else if (maternal.status === 'APPROACHING_END') {
        summary.approachingEndCycleCount += 1;
        alerts.push({
          id: `cull-approaching-${animal.id}`,
          category: 'CULLING',
          severity: 'WARNING',
          title: `Último ciclo (${maternal.partosCount}/${TARGET_MAX_BIRTHS} partos): ${animal.name}`,
          description: maternal.isElite
            ? `Madre destacada (prom. ${maternal.avgBornAlive} crías · ${maternal.avgBirthWeight} g). Seleccionar hembra de reemplazo en su próximo parto.`
            : `Próxima a completar 5 partos (prom. ${maternal.avgBornAlive} crías vivas). Planificar reemplazo.`,
          date: maternal.lastBirthDate || todayUTC.toISOString(),
          href: '/animals',
          animalId: animal.id,
          animalName: animal.name,
        });
      }

      // Highlight elite mothers producing great offspring BEFORE reaching birth 5
      if (maternal.isElite && maternal.partosCount < TARGET_MAX_BIRTHS) {
        summary.eliteMothersCount += 1;
        alerts.push({
          id: `selection-elite-${animal.id}`,
          category: 'SELECTION',
          severity: 'POSITIVE',
          title: `Saca buenas crías (${maternal.partosCount}/${TARGET_MAX_BIRTHS}): ${animal.name}`,
          description: `Prom. ${maternal.avgBornAlive} crías vivas · ${maternal.avgBirthWeight} g al nacer · ${maternal.survivalRate}% supervivencia. Priorizar descendencia para plantel.`,
          date: maternal.lastBirthDate || todayUTC.toISOString(),
          href: '/production',
          animalId: animal.id,
          animalName: animal.name,
        });
      }
    }

    // 3. Strict mating eligibility alert (good empadre filter)
    if (matingEval.eligible) {
      summary.matingReadyCount += 1;
      const partoTag =
        animal.gender === 'HEMBRA' && maternal
          ? ` · ${maternal.partosCount}/${TARGET_MAX_BIRTHS} partos`
          : '';
      alerts.push({
        id: `mating-${animal.id}`,
        category: 'MATING',
        severity: 'INFO',
        title: `Apto buen empadre: ${animal.name} (${animal.gender})`,
        description: `Raza ${animal.breed} · ${matingEval.age.label} · ${animal.currentWeight} g (mín. ${matingEval.minWeight} g)${partoTag}.`,
        date: todayUTC.toISOString(),
        href: '/animals',
        animalId: animal.id,
        animalName: animal.name,
      });
    }
  }

  // 4. Upcoming or recently overdue weaning alerts (+14 days)
  const activeAnimalMap = new Map(
    animals
      .filter((a) => a.status === 'HEALTHY' || a.status === 'SICK')
      .map((a) => [a.id, a])
  );

  for (const log of reproductionLogs) {
    if (!log.weaningDate || !activeAnimalMap.has(log.motherId)) continue;
    const daysUntilWeaning = diffCalendarDays(todayUTC, log.weaningDate);

    // Show window: from 7 days overdue up to 3 days ahead
    if (daysUntilWeaning >= -7 && daysUntilWeaning <= 3) {
      summary.pendingWeaningsCount += 1;
      const mother = activeAnimalMap.get(log.motherId);
      const isDueOrOverdue = daysUntilWeaning <= 0;

      alerts.push({
        id: `weaning-${log.id}`,
        category: 'WEANING',
        severity: isDueOrOverdue ? 'CRITICAL' : 'WARNING',
        title: isDueOrOverdue
          ? `Destete pendiente hoy/vencido: Poza ${log.poza}`
          : `Destete en ${daysUntilWeaning} ${daysUntilWeaning === 1 ? 'día' : 'días'}: Poza ${log.poza}`,
        description: `Madre ${mother.name} · ${log.bornAlive} crías vivas · Destete programado ${formatCalendarDate(log.weaningDate)}.`,
        date: log.weaningDate,
        href: '/production',
        animalId: mother.id,
        animalName: mother.name,
      });
    }
  }

  // 5. Global farm KPI alerts (morbidity / ICA)
  if (metrics) {
    const morbidity = Number(metrics.tasaMorbilidad || 0);
    const ica =
      metrics.eficiencia?.indiceConversionAlimenticia === null ||
      metrics.eficiencia?.indiceConversionAlimenticia === undefined
        ? null
        : Number(metrics.eficiencia.indiceConversionAlimenticia);

    if (morbidity >= 15) {
      alerts.push({
        id: 'farm-morbidity',
        category: 'FARM',
        severity: 'CRITICAL',
        title: `Morbilidad elevada (${morbidity}%)`,
        description: `${metrics.animalesEnfermos} de ${metrics.poblacionActiva} cuyes activos en tratamiento. Revisar bioseguridad, ventilación y densidad de pozas.`,
        date: todayUTC.toISOString(),
        href: '/health',
      });
    }

    if (ica !== null && Number.isFinite(ica) && ica > 5) {
      alerts.push({
        id: 'farm-ica',
        category: 'FARM',
        severity: 'WARNING',
        title: `ICA elevado (${ica.toFixed(2)})`,
        description:
          'Conversión alimenticia por encima del rango óptimo (<= 5.0). Revisar desperdicio de alimento, ración y ganancias de peso.',
        date: todayUTC.toISOString(),
        href: '/feeding',
      });
    }
  }

  alerts.sort(
    (a, b) =>
      (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) ||
      new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const byCategory = {
    HEALTH: 0,
    CULLING: 0,
    WEANING: 0,
    SELECTION: 0,
    MATING: 0,
    FARM: 0,
  };

  let critical = 0;
  let warning = 0;
  let positive = 0;
  let info = 0;

  for (const alert of alerts) {
    if (byCategory[alert.category] !== undefined) {
      byCategory[alert.category] += 1;
    }
    if (alert.severity === 'CRITICAL') critical += 1;
    else if (alert.severity === 'WARNING') warning += 1;
    else if (alert.severity === 'POSITIVE') positive += 1;
    else info += 1;
  }

  return {
    alerts,
    counts: {
      total: alerts.length,
      critical,
      warning,
      positive,
      info,
      byCategory,
    },
    summary,
  };
}
