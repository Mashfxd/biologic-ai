import { toCalendarDateUTC } from './dates.mjs';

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
  Conejo: {
    label: 'Conejo',
    breeds: [
      { value: 'Nueva Zelanda', label: 'Nueva Zelanda' },
      { value: 'California', label: 'California' },
      { value: 'Chinchilla', label: 'Chinchilla' },
      { value: 'Rex', label: 'Rex' },
      { value: 'Criolla', label: 'Criolla / Mejorada' },
      { value: 'Otra', label: 'Otra' },
    ],
    matingWeightGrams: {
      HEMBRA: 2800,
      MACHO: 3000,
    },
    weaningDays: 30,
  },
  Gallina: {
    label: 'Gallina',
    breeds: [
      { value: 'Hy-Line', label: 'Hy-Line (Ponedora)' },
      { value: 'Lohmann', label: 'Lohmann Brown' },
      { value: 'Rhode Island Red', label: 'Rhode Island Red' },
      { value: 'Cobb 500', label: 'Cobb 500 (Engorde)' },
      { value: 'Criolla', label: 'Criolla' },
      { value: 'Otra', label: 'Otra' },
    ],
    matingWeightGrams: {
      HEMBRA: 1500,
      MACHO: 2000,
    },
    weaningDays: 0,
  },
};

export const SPECIES_LIST = Object.keys(SPECIES_CONFIG);

export function getSpeciesConfig(species) {
  return SPECIES_CONFIG[species] || SPECIES_CONFIG.Cuy;
}

export function getBreedsForSpecies(species) {
  return getSpeciesConfig(species).breeds;
}

/**
 * Determines if an active animal meets the species- and sex-specific weight
 * threshold for reproduction. Sold or deceased animals are never eligible.
 */
export function isAnimalReadyForMating({
  species = 'Cuy',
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

  const config = getSpeciesConfig(species);
  const threshold = config.matingWeightGrams?.[gender];
  if (!threshold) {
    return false;
  }

  return weight >= threshold;
}

/**
 * Calculates weaning date in UTC based on the mother's species.
 * Returns null for species without weaning (e.g., poultry).
 */
export function calculateWeaningDate(species, birthDate) {
  const { weaningDays } = getSpeciesConfig(species);
  if (!weaningDays || weaningDays <= 0) {
    return null;
  }

  const normalizedBirth = toCalendarDateUTC(birthDate);
  normalizedBirth.setUTCDate(normalizedBirth.getUTCDate() + weaningDays);
  return normalizedBirth;
}
