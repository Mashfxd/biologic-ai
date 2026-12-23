import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCalendarDateUTC,
  getTodayCalendarDateUTC,
  formatCalendarDate,
  calculateAgeInMonthsAndDays,
} from '../lib/dates.mjs';
import {
  SPECIES_LIST,
  isAnimalReadyForMating,
  evaluateAnimalMatingEligibility,
  evaluateMaternalPerformance,
  calculateWeaningDate,
  getBreedsForSpecies,
} from '../lib/species-config.mjs';
import { buildSystemAlerts } from '../lib/alerts.mjs';
import { createRateLimiter } from '../lib/rate-limit.mjs';
import { generateRuleBasedAnalysis } from '../lib/geminiService.js';
import {
  animalSchema,
  createUserSchema,
  updateUserSchema,
} from '../lib/validations.js';

test('calendar date and age helpers stay stable in America/Lima including month-end edges', () => {
  const normalized = toCalendarDateUTC('2026-11-05');
  assert.equal(normalized.toISOString(), '2026-11-05T00:00:00.000Z');
  assert.equal(formatCalendarDate(normalized), '05/11/2026');

  const lateLimaNight = new Date('2026-11-06T03:30:00.000Z');
  assert.equal(
    getTodayCalendarDateUTC('America/Lima', lateLimaNight).toISOString(),
    '2026-11-05T00:00:00.000Z'
  );

  assert.equal(calculateAgeInMonthsAndDays('2026-01-15', '2026-04-27').label, '3m 12d');
  assert.equal(calculateAgeInMonthsAndDays('2026-01-31', '2026-03-02').label, '1m 2d');
  assert.equal(calculateAgeInMonthsAndDays('2026-01-01', '2026-03-17').totalDays, 75);
});

test('strict breed-differentiated mating rules enforce weight, age, health, lactation rest, and < 5 births', () => {
  assert.deepEqual(SPECIES_LIST, ['Cuy']);
  assert.ok(getBreedsForSpecies().some((b) => b.value === 'Andina'));

  const today = '2026-06-01';

  // Andina female: 700g >= 680g and 90 days >= 75 days -> eligible
  assert.equal(
    isAnimalReadyForMating(
      {
        breed: 'Andina',
        gender: 'HEMBRA',
        currentWeight: 700,
        status: 'HEALTHY',
        purpose: 'Reproductor',
        birthDate: '2026-03-03',
      },
      [],
      today
    ),
    true
  );

  // Perú female at 700g (< 800g) -> NOT eligible
  assert.equal(
    isAnimalReadyForMating(
      {
        breed: 'Perú',
        gender: 'HEMBRA',
        currentWeight: 700,
        status: 'HEALTHY',
        purpose: 'Reproductor',
        birthDate: '2026-03-03',
      },
      [],
      today
    ),
    false
  );

  // Too young (< 75 days) even with high weight -> NOT eligible
  assert.equal(
    isAnimalReadyForMating(
      {
        breed: 'Andina',
        gender: 'HEMBRA',
        currentWeight: 820,
        status: 'HEALTHY',
        purpose: 'Reproductor',
        birthDate: '2026-04-15',
      },
      [],
      today
    ),
    false
  );

  // SICK or Descarte -> NOT eligible
  assert.equal(
    isAnimalReadyForMating(
      {
        breed: 'Andina',
        gender: 'HEMBRA',
        currentWeight: 820,
        status: 'SICK',
        purpose: 'Reproductor',
        birthDate: '2026-01-01',
      },
      [],
      today
    ),
    false
  );
  assert.equal(
    isAnimalReadyForMating(
      {
        breed: 'Andina',
        gender: 'HEMBRA',
        currentWeight: 820,
        status: 'HEALTHY',
        purpose: 'Descarte',
        birthDate: '2026-01-01',
      },
      [],
      today
    ),
    false
  );

  // Post-birth 14-day lactation rest blocks mating until weaning date
  const recentBirth = [
    {
      birthDate: '2026-05-25',
      weaningDate: '2026-06-08',
      bornAlive: 3,
      bornDead: 0,
      avgBirthWeight: 130,
    },
  ];
  const restEval = evaluateAnimalMatingEligibility(
    {
      breed: 'Andina',
      gender: 'HEMBRA',
      currentWeight: 900,
      status: 'HEALTHY',
      purpose: 'Reproductor',
      birthDate: '2025-10-01',
    },
    recentBirth,
    today
  );
  assert.equal(restEval.eligible, false);
  assert.equal(restEval.maternal.inLactationRest, true);
  assert.equal(restEval.maternal.lactationDaysRemaining, 7);

  assert.equal(
    calculateWeaningDate('Cuy', '2026-01-01').toISOString(),
    '2026-01-15T00:00:00.000Z'
  );
});

test('maternal evaluation identifies elite mothers, early cull candidates before birth 5, and 5-birth cycle completion', () => {
  const today = '2026-12-20';

  const eliteLogs = [
    { birthDate: '2026-05-01', weaningDate: '2026-05-15', bornAlive: 3, bornDead: 0, avgBirthWeight: 130 },
    { birthDate: '2026-08-01', weaningDate: '2026-08-15', bornAlive: 4, bornDead: 0, avgBirthWeight: 128 },
  ];
  const elite = evaluateMaternalPerformance(eliteLogs, today);
  assert.equal(elite.status, 'ELITE');
  assert.equal(elite.isElite, true);
  assert.equal(elite.partosCount, 2);

  const lowLogs = [
    { birthDate: '2026-05-01', weaningDate: '2026-05-15', bornAlive: 1, bornDead: 1, avgBirthWeight: 92 },
    { birthDate: '2026-08-01', weaningDate: '2026-08-15', bornAlive: 1, bornDead: 0, avgBirthWeight: 95 },
  ];
  const low = evaluateMaternalPerformance(lowLogs, today);
  assert.equal(low.status, 'EARLY_CULL');
  assert.equal(low.isLowPerformance, true);

  const fiveBirths = [
    { birthDate: '2025-06-01', weaningDate: '2025-06-15', bornAlive: 3, bornDead: 0, avgBirthWeight: 125 },
    { birthDate: '2025-09-01', weaningDate: '2025-09-15', bornAlive: 3, bornDead: 0, avgBirthWeight: 126 },
    { birthDate: '2025-12-01', weaningDate: '2025-12-15', bornAlive: 4, bornDead: 0, avgBirthWeight: 128 },
    { birthDate: '2026-03-01', weaningDate: '2026-03-15', bornAlive: 3, bornDead: 0, avgBirthWeight: 130 },
    { birthDate: '2026-06-01', weaningDate: '2026-06-15', bornAlive: 3, bornDead: 0, avgBirthWeight: 124 },
  ];
  const cycleEnd = evaluateMaternalPerformance(fiveBirths, today);
  assert.equal(cycleEnd.status, 'CYCLE_COMPLETE');
  assert.equal(cycleEnd.partosCount, 5);
});

test('buildSystemAlerts consolidates active health, elite selection, early/final culling, weaning, and strict mating alerts', () => {
  const today = '2026-06-10';
  const animals = [
    {
      id: 1,
      name: 'AND-01',
      breed: 'Andina',
      gender: 'HEMBRA',
      status: 'HEALTHY',
      purpose: 'Reproductor',
      birthDate: '2025-09-01',
      currentWeight: 920,
    },
    {
      id: 2,
      name: 'PER-02',
      breed: 'Perú',
      gender: 'HEMBRA',
      status: 'SICK',
      purpose: 'Engorde',
      birthDate: '2026-01-01',
      currentWeight: 850,
    },
    {
      id: 3,
      name: 'LOW-03',
      breed: 'Inti',
      gender: 'HEMBRA',
      status: 'HEALTHY',
      purpose: 'Reproductor',
      birthDate: '2025-06-01',
      currentWeight: 900,
    },
  ];

  const reproductionLogs = [
    // AND-01: 2 great births, recent weaning due in 2 days -> ELITE + WEANING, blocked from MATING during lactation rest
    { id: 10, poza: 'E1', motherId: 1, birthDate: '2026-02-01', weaningDate: '2026-02-15', bornAlive: 4, bornDead: 0, avgBirthWeight: 130 },
    { id: 11, poza: 'E1', motherId: 1, birthDate: '2026-05-29', weaningDate: '2026-06-12', bornAlive: 3, bornDead: 0, avgBirthWeight: 128 },
    // LOW-03: 2 poor births -> EARLY_CULL, excluded from MATING
    { id: 12, poza: 'E2', motherId: 3, birthDate: '2026-01-01', weaningDate: '2026-01-15', bornAlive: 1, bornDead: 1, avgBirthWeight: 90 },
    { id: 13, poza: 'E2', motherId: 3, birthDate: '2026-04-01', weaningDate: '2026-04-15', bornAlive: 1, bornDead: 0, avgBirthWeight: 95 },
  ];

  const sickLogs = new Map([
    [2, { id: 99, animal_id: 2, diagnostic: 'Neumonía', treatment: 'Antibiótico', date: '2026-06-09' }],
  ]);

  const result = buildSystemAlerts({
    animals,
    sickHealthLogsByAnimal: sickLogs,
    reproductionLogs,
    today,
  });

  assert.equal(result.summary.activeSickCount, 1);
  assert.equal(result.summary.eliteMothersCount, 1);
  assert.equal(result.summary.earlyCullCandidatesCount, 1);
  assert.equal(result.summary.pendingWeaningsCount, 1);
  assert.equal(result.summary.matingReadyCount, 0);
  assert.ok(result.alerts.some((a) => a.category === 'HEALTH' && a.animalId === 2));
  assert.ok(result.alerts.some((a) => a.category === 'SELECTION' && a.animalId === 1));
  assert.ok(result.alerts.some((a) => a.category === 'CULLING' && a.animalId === 3));
  assert.ok(result.alerts.some((a) => a.category === 'WEANING' && a.animalId === 1));
});

test('animalSchema accepts Cuy, rejects non-cuy species, and rejects future birthDate', () => {
  const validCuy = animalSchema.safeParse({
    name: 'CUY-01',
    species: 'Cuy',
    breed: 'Perú',
    birthDate: '2026-01-10',
    gender: 'HEMBRA',
    status: 'HEALTHY',
    currentWeight: 850,
  });
  assert.equal(validCuy.success, true);

  const rejectedRabbit = animalSchema.safeParse({
    name: 'CON-01',
    species: 'Conejo',
    breed: 'Nueva Zelanda',
    birthDate: '2026-01-10',
    gender: 'HEMBRA',
    status: 'HEALTHY',
    currentWeight: 2900,
  });
  assert.equal(rejectedRabbit.success, false);

  const futureBirth = animalSchema.safeParse({
    name: 'CUY-FUT',
    species: 'Cuy',
    breed: 'Andina',
    birthDate: '2099-01-01',
    gender: 'HEMBRA',
    status: 'HEALTHY',
    currentWeight: 700,
  });
  assert.equal(futureBirth.success, false);
});

test('rate limiter blocks after exceeding limit and resets after window', async () => {
  const limiter = createRateLimiter({ prefix: 'test', limit: 2, windowMs: 1000 });
  const t0 = 1_000_000;

  assert.equal((await limiter.check('1.2.3.4', t0)).allowed, true);
  assert.equal((await limiter.check('1.2.3.4', t0 + 100)).allowed, true);

  const blocked = await limiter.check('1.2.3.4', t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const afterReset = await limiter.check('1.2.3.4', t0 + 1100);
  assert.equal(afterReset.allowed, true);
});

test('rule-based AI analysis handles null ICA and includes reproductive selection alerts', () => {
  const output = generateRuleBasedAnalysis({
    activePopulation: 10,
    sickAnimals: 0,
    morbidityRate: 0,
    mortalityRate: 0,
    avgCurrentWeight: 720,
    totalBirths: 6,
    avgBirthsPerDelivery: 3,
    ica: null,
    reproductionAlerts: {
      eliteMothersCount: 2,
      earlyCullCandidatesCount: 1,
      cycleCompleteCullCount: 0,
      pendingWeaningsCount: 1,
    },
  });

  assert.match(output, /al menos dos pesajes/i);
  assert.doesNotMatch(output, /ICA de 0\.00/);
  assert.match(output, /2 madre\(s\) destacada\(s\)/i);
  assert.match(output, /1 madre\(s\) con bajo desempeño/i);
});

test('user schemas enforce minimum 10-character passwords', () => {
  const weak = createUserSchema.safeParse({
    username: 'operador1',
    email: 'op@granja.pe',
    password: 'short',
    role: 'OPERATOR',
  });
  assert.equal(weak.success, false);

  const strong = createUserSchema.safeParse({
    username: 'operador1',
    email: 'op@granja.pe',
    password: 'ClaveSegura123',
    role: 'OPERATOR',
  });
  assert.equal(strong.success, true);

  const keepEmptyOnUpdate = updateUserSchema.safeParse({
    id: 2,
    username: 'operador1',
    email: 'op@granja.pe',
    role: 'OPERATOR',
    password: '',
  });
  assert.equal(keepEmptyOnUpdate.success, true);
});
