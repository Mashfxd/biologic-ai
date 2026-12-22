import { toCalendarDateUTC } from './dates.mjs';

export const DEFAULT_SPECIES = 'Cuy';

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
    matingWeightGrams: {
      HEMBRA: 800,
      MACHO: 900,
    },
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

/**
 * Determines if an active guinea pig meets the sex-specific mating weight
 * threshold (Hembras >= 800 g, Machos >= 900 g).
 */
export function isAnimalReadyForMating({
  gender,
  currentWeight,
  status = 'HEALTHY',
}) {
  if (status === 'SOLD' || status === 'DECEASED') {
    return false;
  }

  const weight = Number(currentWeight);
  if (!Number.isFinite(weight) || weight <= 0) {
    return false;
  }

  const threshold = SPECIES_CONFIG.Cuy.matingWeightGrams?.[gender];
  if (!threshold) {
    return false;
  }

  return weight >= threshold;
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
