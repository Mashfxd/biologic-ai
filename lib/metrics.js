import prisma from '@/lib/prisma';
import { calculateEfficiency } from '@/lib/feed-efficiency.mjs';
import { getSystemAlerts } from '@/lib/alerts-server';

function getIcaInterpretation(ica) {
  if (typeof ica !== 'number' || !Number.isFinite(ica) || ica <= 0) {
    return 'Aún no hay datos suficientes para calcular el ICA.';
  }

  if (ica <= 3) {
    return 'ICA eficiente. El alimento se está convirtiendo adecuadamente en ganancia de peso.';
  }

  if (ica <= 5) {
    return 'ICA aceptable. Conviene monitorear la dieta y el crecimiento.';
  }

  return 'ICA elevado. Puede existir baja ganancia de peso o uso ineficiente del alimento.';
}

const MONTH_LABELS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export function buildMonthlyGrowthSeries(growthRecords, maxMonths = 6) {
  const buckets = new Map();

  for (const record of growthRecords) {
    const date = new Date(record.date);
    if (Number.isNaN(date.getTime())) continue;

    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;

    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        label: `${MONTH_LABELS[month]} ${String(year).slice(-2)}`,
        totalWeight: 0,
        count: 0,
      });
    }

    const bucket = buckets.get(key);
    bucket.totalWeight += Number(record.weight || 0);
    bucket.count += 1;
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-maxMonths)
    .map((bucket) => ({
      key: bucket.key,
      label: bucket.label,
      avgWeight: Number((bucket.totalWeight / bucket.count).toFixed(1)),
      samples: bucket.count,
    }));
}

export async function getMetrics() {
  const [
    statusCounts,
    weightStats,
    productionStats,
    growthRecords,
    feedingRecords,
    recentAlerts,
  ] = await Promise.all([
    prisma.animal.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.animal.aggregate({
      where: {
        status: { in: ['HEALTHY', 'SICK'] },
      },
      _avg: {
        currentWeight: true,
      },
    }),
    prisma.reproductionLog.aggregate({
      _sum: {
        bornAlive: true,
      },
      _avg: {
        bornAlive: true,
        avgBirthWeight: true,
      },
    }),
    prisma.growthLog.findMany({
      orderBy: [{ animal_id: 'asc' }, { date: 'asc' }],
      select: {
        id: true,
        animal_id: true,
        weight: true,
        date: true,
      },
    }),
    prisma.feedingLog.findMany({
      select: { animal_id: true, date: true, quantity: true },
    }),
    prisma.healthLog.findMany({
      take: 5,
      orderBy: {
        date: 'desc',
      },
      include: {
        animal: {
          select: {
            id: true,
            name: true,
            litterCode: true,
          },
        },
      },
    }),
  ]);

  const countsByStatus = Object.fromEntries(
    statusCounts.map((row) => [row.status, row._count._all])
  );

  const healthyAnimals = countsByStatus.HEALTHY || 0;
  const sickAnimals = countsByStatus.SICK || 0;
  const deceasedAnimals = countsByStatus.DECEASED || 0;
  const soldAnimals = countsByStatus.SOLD || 0;

  const activeAnimals = healthyAnimals + sickAnimals;
  const totalRegisteredAnimals =
    healthyAnimals + sickAnimals + deceasedAnimals + soldAnimals;

  const efficiency = calculateEfficiency(growthRecords, feedingRecords);
  const totalFoodKg = efficiency.food;
  const totalWeightGainGrams = efficiency.gain;
  const totalWeightGainKg = efficiency.gain / 1000;
  const animalsWithValidGrowth = efficiency.count;
  const ica = efficiency.ica;

  const mortalityRate =
    totalRegisteredAnimals > 0
      ? ((deceasedAnimals / totalRegisteredAnimals) * 100).toFixed(1)
      : '0.0';

  const morbidityRate =
    activeAnimals > 0
      ? ((sickAnimals / activeAnimals) * 100).toFixed(1)
      : '0.0';

  const baseMetrics = {
    poblacionActiva: activeAnimals,
    totalAnimalesRegistrados: totalRegisteredAnimals,

    animalesEnfermos: sickAnimals,
    animalesFallecidos: deceasedAnimals,

    tasaMortalidad: mortalityRate,
    tasaMorbilidad: morbidityRate,

    pesoPromedioActual: Number(weightStats._avg.currentWeight || 0).toFixed(2),

    produccion: {
      totalCrias: productionStats._sum.bornAlive || 0,
      promedioCriasPorParto: (productionStats._avg.bornAlive || 0).toFixed(1),
      pesoPromedioNacimiento: (
        productionStats._avg.avgBirthWeight || 0
      ).toFixed(2),
    },

    eficiencia: {
      alimentoTotalKg: totalFoodKg.toFixed(2),
      gananciaPesoTotalKg: totalWeightGainKg.toFixed(2),
      gananciaPesoTotalGramos: totalWeightGainGrams.toFixed(2),
      animalesConCrecimientoValido: animalsWithValidGrowth,
      indiceConversionAlimenticia: ica === null ? null : ica.toFixed(2),
      interpretacionICA: getIcaInterpretation(ica),
    },

    evolucionPesoMensual: buildMonthlyGrowthSeries(growthRecords),

    alertasRecientes: recentAlerts,
  };

  const alertasSistema = await getSystemAlerts({ metrics: baseMetrics });

  return {
    ...baseMetrics,
    alertasSistema,
  };
}
