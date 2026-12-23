import prisma from '@/lib/prisma';
import { buildSystemAlerts } from '@/lib/alerts.mjs';
import { getTodayCalendarDateUTC } from '@/lib/dates.mjs';

export async function getSystemAlerts({ metrics = null } = {}) {
  const [animals, recentHealthLogs, reproductionLogs] = await Promise.all([
    prisma.animal.findMany({
      where: {
        status: { in: ['HEALTHY', 'SICK'] },
      },
      select: {
        id: true,
        name: true,
        species: true,
        breed: true,
        gender: true,
        status: true,
        purpose: true,
        birthDate: true,
        currentWeight: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.healthLog.findMany({
      where: {
        animal: {
          status: 'SICK',
        },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        animal_id: true,
        diagnostic: true,
        treatment: true,
        date: true,
      },
    }),
    prisma.reproductionLog.findMany({
      orderBy: [{ birthDate: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        poza: true,
        motherId: true,
        birthDate: true,
        bornAlive: true,
        bornDead: true,
        avgBirthWeight: true,
        weaningDate: true,
      },
    }),
  ]);

  const sickHealthLogsByAnimal = new Map();
  for (const log of recentHealthLogs) {
    if (!sickHealthLogsByAnimal.has(log.animal_id)) {
      sickHealthLogsByAnimal.set(log.animal_id, log);
    }
  }

  const today = getTodayCalendarDateUTC();

  // Compute basic farm morbidity inline when full metrics were not passed
  let effectiveMetrics = metrics;
  if (!effectiveMetrics && animals.length > 0) {
    const sickCount = animals.filter((a) => a.status === 'SICK').length;
    effectiveMetrics = {
      poblacionActiva: animals.length,
      animalesEnfermos: sickCount,
      tasaMorbilidad: ((sickCount / animals.length) * 100).toFixed(1),
    };
  }

  const result = buildSystemAlerts({
    animals,
    sickHealthLogsByAnimal,
    reproductionLogs,
    metrics: effectiveMetrics,
    today,
  });

  return {
    ...result,
    updatedAt: new Date().toISOString(),
  };
}
