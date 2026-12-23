import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { healthLogSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/auth';
import { toCalendarDateUTC } from '@/lib/dates.mjs';
import { handleApiError } from '@/lib/api-errors';

const animalSelect = {
  select: {
    id: true,
    name: true,
    species: true,
    status: true,
  },
};

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const records = await prisma.healthLog.findMany({
      include: {
        animal: animalSelect,
      },
      orderBy: {
        date: 'desc',
      },
    });

    return NextResponse.json(records || []);
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/health',
      fallbackMessage: 'Error al obtener registros de salud',
    });
  }
}

export async function POST(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = healthLogSchema.safeParse(body);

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

    const record = await prisma.$transaction(async (tx) => {
      const animal = await tx.animal.findUnique({
        where: { id: data.animal_id },
        select: { id: true, status: true, birthDate: true },
      });

      if (!animal) {
        throw new Error('ANIMAL_NOT_FOUND');
      }

      if (animal.status === 'SOLD' || animal.status === 'DECEASED') {
        throw new Error('ANIMAL_NOT_ACTIVE');
      }

      if (data.date < toCalendarDateUTC(animal.birthDate)) {
        throw new Error('DATE_BEFORE_BIRTH');
      }

      await tx.animal.update({
        where: { id: data.animal_id },
        data: { status: 'SICK', readyForMating: false },
      });

      return tx.healthLog.create({
        data: {
          animal_id: data.animal_id,
          diagnostic: data.diagnostic,
          treatment: data.treatment,
          date: data.date,
        },
        include: {
          animal: animalSelect,
        },
      });
    });

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/health',
      fallbackMessage: 'Error al crear registro de salud',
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

    const parsed = healthLogSchema.safeParse(body);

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

    const record = await prisma.$transaction(async (tx) => {
      const animal = await tx.animal.findUnique({
        where: { id: data.animal_id },
        select: { id: true, status: true, birthDate: true },
      });

      if (!animal) {
        throw new Error('ANIMAL_NOT_FOUND');
      }

      if (animal.status === 'SOLD' || animal.status === 'DECEASED') {
        throw new Error('ANIMAL_NOT_ACTIVE');
      }

      if (data.date < toCalendarDateUTC(animal.birthDate)) {
        throw new Error('DATE_BEFORE_BIRTH');
      }

      // Do NOT force status = 'SICK' on historical log edits; a recovered animal
      // should remain HEALTHY when correcting a typo in past clinical notes.
      return tx.healthLog.update({
        where: { id },
        data: {
          animal_id: data.animal_id,
          diagnostic: data.diagnostic,
          treatment: data.treatment,
          date: data.date,
        },
        include: {
          animal: animalSelect,
        },
      });
    });

    return NextResponse.json(record);
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/health',
      notFoundMessage: 'El registro de salud no existe.',
      fallbackMessage: 'Error al actualizar registro de salud',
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

    await prisma.healthLog.delete({ where: { id } });

    return NextResponse.json({
      message: 'Registro de salud eliminado',
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/health',
      notFoundMessage: 'El registro de salud no existe.',
      fallbackMessage: 'Error al eliminar registro de salud',
    });
  }
}
