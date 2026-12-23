import {
  calculateAgeInMonthsAndDays,
  diffCalendarDays,
  getTodayCalendarDateUTC,
  toCalendarDateUTC,
} from './dates.mjs';

export const DEFAULT_SPECIES = 'Cuy';
export const TARGET_MAX_BIRTHS = 5;

export const CUY_MATING_MIN_AGE_DAYS = {
  HEMBRA: 75, // ~2.5 meses (estándar técnico INIA)
  MACHO: 90, // 3 meses
};

// Pesos mínimos diferenciados por raza (gramos) según estándares INIA
export const CUY_BREED_MATING_WEIGHTS = {
  Perú: { HEMBRA: 800, MACHO: 1000 },
  Inti: { HEMBRA: 750, MACHO: 950 },
  Andina: { HEMBRA: 680, MACHO: 900 },
  Criolla: { HEMBRA: 700, MACHO: 900 },
  Otra: { HEMBRA: 700, MACHO: 900 },
};

export const MATERNAL_THRESHOLDS = {
  minBirthsForEvaluation: 2,
  maxTargetBirths: TARGET_MAX_BIRTHS,
  approachingEndBirths: 4,
  eliteMinAvgBornAlive: 3.0,
  eliteMinAvgBirthWeight: 120,
  eliteMinSurvivalRate: 85,
  lowAvgBornAlive: 2.0,
  lowAvgBirthWeight: 100,
  lowSurvivalRate: 75,
};

export const SPECIES_CONFIG = {
  Cuy: {
    label: 'Cuy',
    breeds: [
      { value: 'Perú', label: 'Raza Perú (Pesada)' },
      { value: 'Andina', label: 'Raza Andina (Prolífica)' },
      { value: 'Inti', label: 'Raza Inti (Intermedia)' },
      { value: 'Criolla', label: 'Criolla / Mejorada' },
      { value: 'Otra', label: 'Otra' },
    ],
    matingWeightGrams: CUY_BREED_MATING_WEIGHTS.Perú,
    weaningDays: 14,
  },
};

export const SPECIES_LIST = [DEFAULT_SPECIES];

export function getSpeciesConfig() {
  return SPECIES_CONFIG.Cuy;
}

export function getBreedsForSpecies() {
  return SPECIES_CONFIG.Cuy.breeds;
}

export function getMinMatingWeight(breed, gender) {
  const breedRule =
    CUY_BREED_MATING_WEIGHTS[breed] || CUY_BREED_MATING_WEIGHTS.Otra;
  return breedRule?.[gender] ?? null;
}

export function getMinMatingAgeDays(gender) {
  return CUY_MATING_MIN_AGE_DAYS[gender] ?? null;
}

/**
 * Evaluates a female's reproductive history (derived 100% from ReproductionLog)
 * to determine birth count (X/5), lactation rest, elite selection status, or early/final culling.
 */
export function evaluateMaternalPerformance(
  reproductionLogs = [],
  today = getTodayCalendarDateUTC()
) {
  const logs = Array.isArray(reproductionLogs) ? reproductionLogs : [];
  const partosCount = logs.length;

  if (partosCount === 0) {
    return {
      partosCount: 0,
      maxBirths: TARGET_MAX_BIRTHS,
      totalBornAlive: 0,
      totalBornDead: 0,
      avgBornAlive: null,
      avgBirthWeight: null,
      survivalRate: null,
      lastBirthDate: null,
      lastWeaningDate: null,
      inLactationRest: false,
      lactationDaysRemaining: 0,
      isElite: false,
      isLowPerformance: false,
      status: 'NEW',
      label: 'Sin partos (0/5)',
    };
  }

  let totalBornAlive = 0;
  let totalBornDead = 0;
  let totalBirthWeight = 0;
  let lastBirthDate = null;
  let lastWeaningDate = null;

  for (const log of logs) {
    const alive = Number(log.bornAlive || 0);
    const dead = Number(log.bornDead || 0);
    totalBornAlive += alive;
    totalBornDead += dead;
    totalBirthWeight += Number(log.avgBirthWeight || 0);

    if (log.birthDate) {
      const bDate = toCalendarDateUTC(log.birthDate);
      if (!lastBirthDate || bDate > lastBirthDate) {
        lastBirthDate = bDate;
        lastWeaningDate = log.weaningDate
          ? toCalendarDateUTC(log.weaningDate)
          : calculateWeaningDate(DEFAULT_SPECIES, bDate);
      }
    }
  }

  const totalBorn = totalBornAlive + totalBornDead;
  const avgBornAlive = Number((totalBornAlive / partosCount).toFixed(1));
  const avgBirthWeight = Number((totalBirthWeight / partosCount).toFixed(1));
  const survivalRate =
    totalBorn > 0 ? Number(((totalBornAlive / totalBorn) * 100).toFixed(1)) : 0;

  const todayUTC = toCalendarDateUTC(today);
  const lactationDaysRemaining = lastWeaningDate
    ? Math.max(0, diffCalendarDays(todayUTC, lastWeaningDate))
    : 0;
  const inLactationRest = lactationDaysRemaining > 0;

  const hasEnoughForEval =
    partosCount >= MATERNAL_THRESHOLDS.minBirthsForEvaluation;

  const isElite =
    hasEnoughForEval &&
    avgBornAlive >= MATERNAL_THRESHOLDS.eliteMinAvgBornAlive &&
    avgBirthWeight >= MATERNAL_THRESHOLDS.eliteMinAvgBirthWeight &&
    survivalRate >= MATERNAL_THRESHOLDS.eliteMinSurvivalRate;

  const isLowPerformance =
    hasEnoughForEval &&
    (avgBornAlive < MATERNAL_THRESHOLDS.lowAvgBornAlive ||
      avgBirthWeight < MATERNAL_THRESHOLDS.lowAvgBirthWeight ||
      survivalRate < MATERNAL_THRESHOLDS.lowSurvivalRate);

  let status = 'ACTIVE';
  let label = `Reproductora activa (${partosCount}/${TARGET_MAX_BIRTHS})`;

  if (partosCount >= TARGET_MAX_BIRTHS) {
    status = 'CYCLE_COMPLETE';
    label = `Fin de ciclo (${partosCount}/${TARGET_MAX_BIRTHS} · Saca)`;
  } else if (isLowPerformance) {
    status = 'EARLY_CULL';
    label = `Bajo desempeño (${partosCount}/${TARGET_MAX_BIRTHS} · Evaluar saca)`;
  } else if (partosCount === MATERNAL_THRESHOLDS.approachingEndBirths) {
    status = 'APPROACHING_END';
    label = isElite
      ? `Madre destacada · Último ciclo (${partosCount}/${TARGET_MAX_BIRTHS})`
      : `Próxima a fin de ciclo (${partosCount}/${TARGET_MAX_BIRTHS})`;
  } else if (isElite) {
    status = 'ELITE';
    label = `Saca buenas crías (${partosCount}/${TARGET_MAX_BIRTHS})`;
  }

  return {
    partosCount,
    maxBirths: TARGET_MAX_BIRTHS,
    totalBornAlive,
    totalBornDead,
    avgBornAlive,
    avgBirthWeight,
    survivalRate,
    lastBirthDate: lastBirthDate ? lastBirthDate.toISOString() : null,
    lastWeaningDate: lastWeaningDate ? lastWeaningDate.toISOString() : null,
    inLactationRest,
    lactationDaysRemaining,
    isElite,
    isLowPerformance,
    status,
    label,
  };
}

/**
 * Strict mating eligibility evaluation for guinea pigs:
 * - Must be HEALTHY (not SICK, SOLD, DECEASED)
 * - Must not have purpose === 'Descarte'
 * - Must meet breed- and sex-specific minimum weight
 * - Must meet sex-specific minimum age (HEMBRA >= 75d, MACHO >= 90d)
 * - For females: partos < 5, not flagged as low performance (early cull),
 *   and must have completed the 14-day post-birth weaning/lactation rest.
 */
export function evaluateAnimalMatingEligibility(
  animal,
  reproductionLogs = [],
  today = getTodayCalendarDateUTC()
) {
  const {
    breed = 'Otra',
    gender,
    currentWeight,
    status = 'HEALTHY',
    purpose = 'Engorde',
    birthDate,
  } = animal || {};

  const minWeight = getMinMatingWeight(breed, gender);
  const minAgeDays = getMinMatingAgeDays(gender);
  const age = calculateAgeInMonthsAndDays(birthDate, today);
  const maternal =
    gender === 'HEMBRA'
      ? evaluateMaternalPerformance(reproductionLogs, today)
      : null;

  const reasons = [];

  if (status !== 'HEALTHY') {
    reasons.push('Solo animales sanos (HEALTHY) son aptos para empadre');
  }

  if (purpose === 'Descarte') {
    reasons.push('Marcado como Descarte');
  }

  const weight = Number(currentWeight);
  if (!Number.isFinite(weight) || weight <= 0 || (minWeight && weight < minWeight)) {
    reasons.push(`Peso insuficiente (mín. ${minWeight} g para raza ${breed})`);
  }

  if (!birthDate) {
    reasons.push('Sin fecha de nacimiento registrada');
  } else if (minAgeDays && age.totalDays < minAgeDays) {
    reasons.push(`Edad insuficiente (mín. ${minAgeDays} días)`);
  }

  if (gender === 'HEMBRA' && maternal) {
    if (maternal.partosCount >= TARGET_MAX_BIRTHS) {
      reasons.push(`Completó ${maternal.partosCount}/${TARGET_MAX_BIRTHS} partos (fin de ciclo)`);
    }
    if (maternal.isLowPerformance) {
      reasons.push('Bajo desempeño reproductivo antes del parto 5 (evaluar saca)');
    }
    if (maternal.inLactationRest) {
      reasons.push(
        `En descanso de lactancia/destete (${maternal.lactationDaysRemaining}d restantes)`
      );
    }
  }

  return {
    eligible: reasons.length === 0 && Boolean(minWeight) && Boolean(minAgeDays),
    reasons,
    age,
    minWeight,
    minAgeDays,
    maternal,
  };
}

/**
 * Convenience boolean wrapper used when synchronizing Animal.readyForMating.
 */
export function isAnimalReadyForMating(
  animal,
  reproductionLogs = [],
  today = getTodayCalendarDateUTC()
) {
  return evaluateAnimalMatingEligibility(animal, reproductionLogs, today)
    .eligible;
}

/**
 * Calculates weaning date in UTC for guinea pigs (+14 days from birth).
 */
export function calculateWeaningDate(_species, birthDate) {
  const normalizedBirth = toCalendarDateUTC(birthDate);
  normalizedBirth.setUTCDate(
    normalizedBirth.getUTCDate() + SPECIES_CONFIG.Cuy.weaningDays
  );
  return normalizedBirth;
}
