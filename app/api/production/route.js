import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { productionSchema } from '@/lib/validations';
import { calculateWeaningDate } from '@/lib/species-config.mjs';
import { handleApiError } from '@/lib/api-errors';

const productionInclude = {
  mother: {
    select: {
      id: true,
      name: true,
      species: true,
      breed: true,
      gender: true,
      currentWeight: true,
    },
  },
  father: {
    select: {
      id: true,
      name: true,
      species: true,
      breed: true,
      gender: true,
      currentWeight: true,
    },
  },
};

function normalizeOptionalId(value) {
  if (value === '' || value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

function normalizeOptionalDate(value) {
  if (value === '' || value === null || value === undefined) {
    return null;
  }

  return value;
}

async function validateParents(motherId, fatherId) {
  const motherAnimal = await prisma.animal.findUnique({
    where: { id: motherId },
    select: { id: true, name: true, species: true, gender: true, status: true },
  });

  if (!motherAnimal) {
    return {
      error: `La madre con ID #${motherId} no existe en el inventario.`,
      status: 404,
    };
  }

  if (motherAnimal.gender !== 'HEMBRA') {
    return {
      error: `El animal ${motherAnimal.name} está registrado como ${motherAnimal.gender}. Debe ser HEMBRA para registrar un parto.`,
      status: 400,
    };
  }

  if (motherAnimal.status === 'SOLD' || motherAnimal.status === 'DECEASED') {
    return {
      error: `La madre ${motherAnimal.name} no está activa en granja. Estado actual: ${motherAnimal.status}.`,
      status: 400,
    };
  }

  if (fatherId) {
    const fatherAnimal = await prisma.animal.findUnique({
      where: { id: fatherId },
      select: { id: true, name: true, species: true, gender: true, status: true },
    });

    if (!fatherAnimal) {
      return {
        error: `El padre con ID #${fatherId} no existe en el inventario.`,
        status: 404,
      };
    }

    if (fatherAnimal.gender !== 'MACHO') {
      return {
        error: `El animal ${fatherAnimal.name} está registrado como ${fatherAnimal.gender}. Debe ser MACHO.`,
        status: 400,
      };
    }

    if (fatherAnimal.status === 'SOLD' || fatherAnimal.status === 'DECEASED') {
      return {
        error: `El padre ${fatherAnimal.name} no está activo en granja. Estado actual: ${fatherAnimal.status}.`,
        status: 400,
      };
    }

    if (fatherAnimal.species !== motherAnimal.species) {
      return {
        error: `El padre (${fatherAnimal.species}) y la madre (${motherAnimal.species}) deben ser de la misma especie.`,
        status: 400,
      };
    }
  }

  return { motherAnimal };
}

function buildProductionData(data, motherId, fatherId, motherSpecies) {
  const matingDate = normalizeOptionalDate(data.matingDate);
  const weaningDate = calculateWeaningDate(motherSpecies, data.birthDate);

  return {
    poza: data.poza.toUpperCase(),
    motherId,
    fatherId,
    matingDate,
    birthDate: data.birthDate,
    bornAlive: data.bornAlive,
    bornDead: data.bornDead || 0,
    avgBirthWeight: data.avgBirthWeight,
    weaningDate,
    observations: data.observations || null,
  };
}

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const logs = await prisma.reproductionLog.findMany({
      include: productionInclude,
      orderBy: {
        birthDate: 'desc',
      },
    });

    return NextResponse.json(logs, { status: 200 });
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/production',
      fallbackMessage: 'No se pudo cargar el historial de partos.',
    });
  }
}

export async function POST(request) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await request.json();
    const parsed = productionSchema.safeParse(body);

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
    const matingDate = normalizeOptionalDate(data.matingDate);
    if (matingDate && matingDate > data.birthDate) {
      return NextResponse.json(
        { error: 'La fecha de empadre no puede ser posterior a la fecha de parto.' },
        { status: 400 }
      );
    }

    const parsedMotherId = Number(data.motherId);
    const parsedFatherId = normalizeOptionalId(data.fatherId);

    const parentValidation = await validateParents(
      parsedMotherId,
      parsedFatherId
    );

    if (parentValidation.error) {
      return NextResponse.json(
        { error: parentValidation.error },
        { status: parentValidation.status }
      );
    }

    const newProductionLog = await prisma.reproductionLog.create({
      data: buildProductionData(
        data,
        parsedMotherId,
        parsedFatherId,
        parentValidation.motherAnimal.species
      ),
      include: productionInclude,
    });

    return NextResponse.json(
      {
        message: 'Parto registrado con éxito.',
        data: newProductionLog,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/production',
      fallbackMessage: 'Error interno del servidor al procesar el registro.',
    });
  }
}

export async function PUT(request) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const body = await request.json();
    const id = Number(body.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const parsed = productionSchema.safeParse(body);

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
    const matingDate = normalizeOptionalDate(data.matingDate);
    if (matingDate && matingDate > data.birthDate) {
      return NextResponse.json(
        { error: 'La fecha de empadre no puede ser posterior a la fecha de parto.' },
        { status: 400 }
      );
    }

    const parsedMotherId = Number(data.motherId);
    const parsedFatherId = normalizeOptionalId(data.fatherId);

    const parentValidation = await validateParents(
      parsedMotherId,
      parsedFatherId
    );

    if (parentValidation.error) {
      return NextResponse.json(
        { error: parentValidation.error },
        { status: parentValidation.status }
      );
    }

    const updatedProductionLog = await prisma.reproductionLog.update({
      where: { id },
      data: buildProductionData(
        data,
        parsedMotherId,
        parsedFatherId,
        parentValidation.motherAnimal.species
      ),
      include: productionInclude,
    });

    return NextResponse.json({
      message: 'Registro de producción actualizado.',
      data: updatedProductionLog,
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/production',
      notFoundMessage: 'El registro de producción no existe.',
      fallbackMessage: 'Error interno del servidor al actualizar el registro.',
    });
  }
}

export async function DELETE(request) {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get('id'));

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    await prisma.reproductionLog.delete({ where: { id } });

    return NextResponse.json({
      message: 'Registro de producción eliminado.',
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/production',
      notFoundMessage: 'El registro de producción no existe.',
      fallbackMessage: 'Error interno del servidor al eliminar el registro.',
    });
  }
}
