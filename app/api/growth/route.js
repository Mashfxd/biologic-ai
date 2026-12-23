import { syncAnimalCurrentWeight } from '@/lib/animal-weight.mjs';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { growthLogSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/auth';
import { toCalendarDateUTC } from '@/lib/dates.mjs';
import { handleApiError } from '@/lib/api-errors';

const animalSelect = {
  select: {
    id: true,
    name: true,
    species: true,
    currentWeight: true,
  },
};

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const records = await prisma.growthLog.findMany({
      include: {
        animal: animalSelect,
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });

    return NextResponse.json(records || []);
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/growth',
      fallbackMessage: 'Error al obtener registros de crecimiento',
    });
  }
}

export async function POST(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = growthLogSchema.safeParse(body);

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

    const record = await prisma.$transaction(
      async (tx) => {
        const animal = await tx.animal.findUnique({
          where: { id: data.animal_id },
          select: { id: true, birthDate: true },
        });

        if (!animal) {
          throw new Error('ANIMAL_NOT_FOUND');
        }

        if (data.date < toCalendarDateUTC(animal.birthDate)) {
          throw new Error('DATE_BEFORE_BIRTH');
        }

        const createdRecord = await tx.growthLog.create({
          data: {
            animal_id: data.animal_id,
            weight: data.weight,
            date: data.date,
          },
          include: {
            animal: animalSelect,
          },
        });

        await syncAnimalCurrentWeight(tx, data.animal_id);

        return createdRecord;
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/growth',
      foreignKeyMessage: 'El animal seleccionado no existe.',
      serializableMessage:
        'Otro usuario modificó los pesajes. Actualiza y vuelve a intentar.',
      fallbackMessage: 'Error al crear registro de crecimiento',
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

    const parsed = growthLogSchema.safeParse(body);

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

    const record = await prisma.$transaction(
      async (tx) => {
        const animal = await tx.animal.findUnique({
          where: { id: data.animal_id },
          select: { id: true, birthDate: true },
        });

        if (!animal) {
          throw new Error('ANIMAL_NOT_FOUND');
        }

        if (data.date < toCalendarDateUTC(animal.birthDate)) {
          throw new Error('DATE_BEFORE_BIRTH');
        }

        const previousRecord = await tx.growthLog.findUnique({
          where: { id },
          select: { animal_id: true },
        });

        const updatedRecord = await tx.growthLog.update({
          where: { id },
          data: {
            animal_id: data.animal_id,
            weight: data.weight,
            date: data.date,
          },
          include: {
            animal: animalSelect,
          },
        });

        if (
          previousRecord?.animal_id &&
          previousRecord.animal_id !== data.animal_id
        ) {
          await syncAnimalCurrentWeight(tx, previousRecord.animal_id);
        }

        await syncAnimalCurrentWeight(tx, data.animal_id);

        return updatedRecord;
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json(record);
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/growth',
      notFoundMessage: 'El registro de pesaje no existe.',
      foreignKeyMessage: 'El animal seleccionado no existe.',
      serializableMessage:
        'Otro usuario modificó los pesajes. Actualiza y vuelve a intentar.',
      fallbackMessage: 'Error al actualizar registro de crecimiento',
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
        const record = await tx.growthLog.findUnique({
          where: { id },
          select: { animal_id: true },
        });

        await tx.growthLog.delete({ where: { id } });

        if (record?.animal_id) {
          await syncAnimalCurrentWeight(tx, record.animal_id);
        }
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json({
      message: 'Registro de crecimiento eliminado',
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/growth',
      notFoundMessage: 'El registro de pesaje no existe.',
      serializableMessage:
        'Otro usuario modificó los pesajes. Actualiza y vuelve a intentar.',
      fallbackMessage: 'Error al eliminar registro de crecimiento',
    });
  }
}
