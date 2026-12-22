import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCalendarDateUTC,
  getTodayCalendarDateUTC,
  formatCalendarDate,
} from '../lib/dates.mjs';
import {
  isAnimalReadyForMating,
  calculateWeaningDate,
  getBreedsForSpecies,
} from '../lib/species-config.mjs';
import { createRateLimiter } from '../lib/rate-limit.mjs';
import { generateRuleBasedAnalysis } from '../lib/geminiService.js';
import { createUserSchema, updateUserSchema } from '../lib/validations.js';

test('calendar date helpers stay stable in America/Lima without shifting days', () => {
  const normalized = toCalendarDateUTC('2026-11-05');
  assert.equal(normalized.toISOString(), '2026-11-05T00:00:00.000Z');
  assert.equal(formatCalendarDate(normalized), '05/11/2026');

  // 2026-11-06T03:30:00Z is still 2026-11-05 22:30 in America/Lima (UTC-5)
  const lateLimaNight = new Date('2026-11-06T03:30:00.000Z');
  assert.equal(
    getTodayCalendarDateUTC('America/Lima', lateLimaNight).toISOString(),
    '2026-11-05T00:00:00.000Z'
  );
});

test('species config applies species-specific breeds, mating weights, and weaning days', () => {
  assert.ok(getBreedsForSpecies('Conejo').some((b) => b.value === 'Nueva Zelanda'));
  assert.ok(getBreedsForSpecies('Gallina').some((b) => b.value === 'Hy-Line'));

  assert.equal(
    isAnimalReadyForMating({ species: 'Cuy', gender: 'HEMBRA', currentWeight: 800, status: 'HEALTHY' }),
    true
  );
  assert.equal(
    isAnimalReadyForMating({ species: 'Cuy', gender: 'HEMBRA', currentWeight: 950, status: 'SOLD' }),
    false
  );
  assert.equal(
    isAnimalReadyForMating({ species: 'Conejo', gender: 'HEMBRA', currentWeight: 950, status: 'HEALTHY' }),
    false
  );
  assert.equal(
    isAnimalReadyForMating({ species: 'Conejo', gender: 'HEMBRA', currentWeight: 2900, status: 'HEALTHY' }),
    true
  );

  assert.equal(
    calculateWeaningDate('Cuy', '2026-01-01').toISOString(),
    '2026-01-15T00:00:00.000Z'
  );
  assert.equal(
    calculateWeaningDate('Conejo', '2026-01-01').toISOString(),
    '2026-01-31T00:00:00.000Z'
  );
  assert.equal(calculateWeaningDate('Gallina', '2026-01-01'), null);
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

test('rule-based AI analysis handles null ICA cleanly without treating it as zero', () => {
  const output = generateRuleBasedAnalysis({
    activePopulation: 10,
    sickAnimals: 0,
    morbidityRate: 0,
    mortalityRate: 0,
    avgCurrentWeight: 720,
    totalBirths: 6,
    avgBirthsPerDelivery: 3,
    ica: null,
  });

  assert.match(output, /al menos dos pesajes/i);
  assert.doesNotMatch(output, /ICA de 0\.00/);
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
