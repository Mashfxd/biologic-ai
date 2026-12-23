import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { animalSchema } from '@/lib/validations';
import { syncAnimalCurrentWeight } from '@/lib/animal-weight.mjs';
import {
  getTodayCalendarDateUTC,
} from '@/lib/dates.mjs';
import {
  evaluateAnimalMatingEligibility,
  isAnimalReadyForMating,
} from '@/lib/species-config.mjs';
import { handleApiError } from '@/lib/api-errors';

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const today = getTodayCalendarDateUTC();
    const animals = await prisma.animal.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        partosComoMadre: {
          orderBy: [{ birthDate: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            birthDate: true,
            bornAlive: true,
            bornDead: true,
            avgBirthWeight: true,
            weaningDate: true,
          },
        },
      },
    });

    const enriched = animals.map(({ partosComoMadre, ...animal }) => {
      const mating = evaluateAnimalMatingEligibility(
        animal,
        partosComoMadre,
        today
      );

      return {
        ...animal,
        readyForMating: mating.eligible,
        age: mating.age,
        partosCount: mating.maternal?.partosCount ?? 0,
        maternal: mating.maternal,
        mating: {
          eligible: mating.eligible,
          reasons: mating.reasons,
          minWeight: mating.minWeight,
          minAgeDays: mating.minAgeDays,
        },
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/animals',
      fallbackMessage: 'Error al obtener animales',
    });
  }
}

export async function POST(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = animalSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Datos inválidos',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const initialWeighDate = getTodayCalendarDateUTC();
    const readyForMating = isAnimalReadyForMating(data, [], initialWeighDate);

    const newAnimal = await prisma.animal.create({
      data: {
        name: data.name,
        species: data.species,
        breed: data.breed,
        birthDate: data.birthDate,
        gender: data.gender,
        status: data.status,
        purpose: data.purpose || 'Engorde',
        litterCode: data.litterCode || null,
        readyForMating,
        currentWeight: data.currentWeight,
        growth_logs: {
          create: { weight: data.currentWeight, date: initialWeighDate },
        },
      },
    });

    return NextResponse.json(newAnimal, { status: 201 });
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/animals',
      fallbackMessage: 'Error interno al crear el animal',
    });
  }
}

export async function PUT(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await req.json();
    const id = Number(body.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const parsed = animalSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Datos inválidos',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const updatedAnimal = await prisma.$transaction(
      async (tx) => {
        const previous = await tx.animal.findUnique({
          where: { id },
          include: {
            partosComoMadre: {
              select: {
                birthDate: true,
                bornAlive: true,
                bornDead: true,
                avgBirthWeight: true,
                weaningDate: true,
              },
            },
          },
        });
        if (!previous) {
          throw new Error('ANIMAL_NOT_FOUND');
        }

        const existingGrowthCount = await tx.growthLog.count({
          where: { animal_id: id },
        });

        if (
          previous.currentWeight !== data.currentWeight ||
          existingGrowthCount === 0
        ) {
          await tx.growthLog.create({
            data: {
              animal_id: id,
              weight: data.currentWeight,
              date: getTodayCalendarDateUTC(),
            },
          });
        }

        await tx.animal.update({
          where: { id },
          data: {
            name: data.name,
            species: data.species,
            breed: data.breed,
            birthDate: data.birthDate,
            gender: data.gender,
            status: data.status,
            purpose: data.purpose || 'Engorde',
            litterCode: data.litterCode || null,
            readyForMating: isAnimalReadyForMating(
              data,
              previous.partosComoMadre || []
            ),
            currentWeight: data.currentWeight,
          },
        });

        await syncAnimalCurrentWeight(tx, id);
        return tx.animal.findUnique({ where: { id } });
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json(updatedAnimal);
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/animals',
      fallbackMessage: 'Error al actualizar animal',
      notFoundMessage: 'El animal que intentas actualizar no existe.',
      serializableMessage:
        'Otro usuario modificó el animal. Actualiza y vuelve a intentar.',
    });
  }
}

export async function DELETE(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    await prisma.$transaction(
      async (tx) => {
        const existingAnimal = await tx.animal.findUnique({
          where: { id },
          select: {
            id: true,
            _count: {
              select: {
                partosComoMadre: true,
                partosComoPadre: true,
                health_logs: true,
                growth_logs: true,
                feeding_logs: true,
              },
            },
          },
        });

        if (!existingAnimal) {
          throw new Error('ANIMAL_NOT_FOUND');
        }

        const counts = existingAnimal._count;
        const hasOperationalHistory =
          counts.partosComoMadre > 0 ||
          counts.partosComoPadre > 0 ||
          counts.health_logs > 0 ||
          counts.feeding_logs > 0 ||
          counts.growth_logs > 1;

        if (hasOperationalHistory) {
          throw new Error('ANIMAL_HAS_HISTORY');
        }

        if (counts.growth_logs === 1) {
          await tx.growthLog.deleteMany({ where: { animal_id: id } });
        }

        await tx.animal.delete({ where: { id } });
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json({
      message: 'Eliminado correctamente',
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/animals',
      fallbackMessage: 'Error al eliminar animal',
      notFoundMessage: 'El animal no existe o ya fue eliminado.',
      foreignKeyMessage:
        'No se puede eliminar el animal porque tiene registros históricos asociados. Cambia su estado a Vendido o Fallecido.',
      serializableMessage:
        'Otro usuario modificó este animal al mismo tiempo. Intenta nuevamente.',
    });
  }
}