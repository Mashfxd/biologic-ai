import { NextResponse } from 'next/server';
import { getMetrics } from '@/lib/metrics';
import { getSystemAlerts } from '@/lib/alerts-server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { analyzeProduction } from '@/lib/geminiService';
import { createRateLimiter } from '@/lib/rate-limit.mjs';
import { handleApiError, rateLimitResponse } from '@/lib/api-errors';

const aiLimiter = createRateLimiter({
  prefix: 'ai-analyze',
  limit: 10,
  windowMs: 60 * 60 * 1000,
});

export async function POST() {
  const { user, response } = await requireAuth();
  if (response) return response;

  try {
    const rate = await aiLimiter.check(`user:${user.id}`);
    if (!rate.allowed) {
      return rateLimitResponse(
        rate,
        `Has alcanzado el límite de análisis con IA por hora. Intenta nuevamente en ${rate.retryAfterSeconds} segundos.`
      );
    }

    const [metrics, animals, growthLogs, feedingLogs, healthLogs] =
      await Promise.all([
        getMetrics(),
        prisma.animal.findMany({
          take: 15,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            name: true,
            species: true,
            breed: true,
            gender: true,
            status: true,
            birthDate: true,
            currentWeight: true,
            purpose: true,
          },
        }),
        prisma.growthLog.findMany({
          take: 20,
          orderBy: { date: 'desc' },
          select: {
            animal_id: true,
            weight: true,
            date: true,
          },
        }),
        prisma.feedingLog.findMany({
          take: 20,
          orderBy: { date: 'desc' },
          select: {
            animal_id: true,
            food_type: true,
            quantity: true,
            date: true,
          },
        }),
        prisma.healthLog.findMany({
          take: 10,
          orderBy: { date: 'desc' },
          select: {
            animal_id: true,
            diagnostic: true,
            treatment: true,
            date: true,
          },
        }),
      ]);

    const systemAlerts = await getSystemAlerts({ metrics });
    const rawIca = metrics.eficiencia.indiceConversionAlimenticia;

    const summary = {
      activePopulation: metrics.poblacionActiva,
      sickAnimals: metrics.animalesEnfermos,
      morbidityRate: Number(metrics.tasaMorbilidad),
      mortalityRate: Number(metrics.tasaMortalidad),
      avgCurrentWeight: Number(metrics.pesoPromedioActual),
      totalBirths: metrics.produccion.totalCrias,
      avgBirthsPerDelivery: Number(metrics.produccion.promedioCriasPorParto),
      ica: rawIca === null ? null : Number(rawIca),
      reproductionAlerts: systemAlerts.summary,
    };

    const result = await analyzeProduction({
      animals,
      growthLogs,
      feedingLogs,
      healthLogs,
      summary,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/ai/analyze',
      fallbackMessage:
        'No se pudo generar el análisis zootécnico en este momento.',
    });
  }
}