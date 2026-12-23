import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { feedingLogSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/auth';
import { toCalendarDateUTC } from '@/lib/dates.mjs';
import { handleApiError } from '@/lib/api-errors';

const animalSelect = {
  select: {
    id: true,
    name: true,
    species: true,
  },
};

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const records = await prisma.feedingLog.findMany({
      include: {
        animal: animalSelect,
      },
      orderBy: { date: 'desc' },
    });

    return NextResponse.json(records || []);
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/feeding',
      fallbackMessage: 'Error al obtener registros de alimentación',
    });
  }
}

export async function POST(req) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = feedingLogSchema.safeParse(body);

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

    const animal = await prisma.animal.findUnique({
      where: { id: data.animal_id },
      select: { id: true, birthDate: true },
    });

    if (!animal) {
      throw new Error('ANIMAL_NOT_FOUND');
    }

    if (data.date < toCalendarDateUTC(animal.birthDate)) {
      throw new Error('DATE_BEFORE_BIRTH');
    }

    const record = await prisma.feedingLog.create({
      data: {
        animal_id: data.animal_id,
        food_type: data.food_type,
        quantity: data.quantity,
        date: data.date,
      },
      include: {
        animal: animalSelect,
      },
    });

    return NextResponse.json(record, { status: 201 });
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/feeding',
      foreignKeyMessage: 'El animal seleccionado no existe.',
      fallbackMessage: 'Error al crear registro de alimentación',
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

    const parsed = feedingLogSchema.safeParse(body);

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

    const animal = await prisma.animal.findUnique({
      where: { id: data.animal_id },
      select: { id: true, birthDate: true },
    });

    if (!animal) {
      throw new Error('ANIMAL_NOT_FOUND');
    }

    if (data.date < toCalendarDateUTC(animal.birthDate)) {
      throw new Error('DATE_BEFORE_BIRTH');
    }

    const record = await prisma.feedingLog.update({
      where: { id },
      data: {
        animal_id: data.animal_id,
        food_type: data.food_type,
        quantity: data.quantity,
        date: data.date,
      },
      include: {
        animal: animalSelect,
      },
    });

    return NextResponse.json(record);
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/feeding',
      notFoundMessage: 'El registro de alimentación no existe.',
      foreignKeyMessage: 'El animal seleccionado no existe.',
      fallbackMessage: 'Error al actualizar registro de alimentación',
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

    await prisma.feedingLog.delete({ where: { id } });

    return NextResponse.json({ message: 'Eliminado' });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/feeding',
      notFoundMessage: 'El registro de alimentación no existe.',
      fallbackMessage: 'Error al eliminar registro de alimentación',
    });
  }
}