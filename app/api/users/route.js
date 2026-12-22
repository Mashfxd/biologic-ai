import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { requireAdmin } from '@/lib/auth';
import { createUserSchema, updateUserSchema } from '@/lib/validations';
import { BCRYPT_ROUNDS } from '@/lib/constants.mjs';
import { handleApiError } from '@/lib/api-errors';

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  try {
    const users = await prisma.user.findMany({
      select: { id: true, username: true, email: true, role: true },
      orderBy: { id: 'asc' },
    });

    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/users',
      fallbackMessage: 'Error al obtener usuarios',
    });
  }
}

export async function POST(req) {
  const { response } = await requireAdmin();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Datos inválidos',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { username, email, password, role } = parsed.data;

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ username }, { email }],
      },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: 'El usuario o email ya están registrados' },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    await prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        role,
      },
    });

    return NextResponse.json(
      { message: 'Usuario creado con éxito' },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/users',
      conflictMessage: 'El usuario o email ya están registrados.',
      fallbackMessage: 'Error interno del servidor',
    });
  }
}

export async function DELETE(req) {
  const { user, response } = await requireAdmin();
  if (response) return response;

  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    if (user.id === id) {
      return NextResponse.json(
        { error: 'No puedes eliminar tu propio usuario' },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      async (tx) => {
        const target = await tx.user.findUnique({
          where: { id },
          select: { id: true, role: true },
        });

        if (!target) {
          const err = new Error('USER_NOT_FOUND');
          err.code = 'P2025';
          throw err;
        }

        if (target.role === 'ADMIN') {
          const adminCount = await tx.user.count({ where: { role: 'ADMIN' } });
          if (adminCount <= 1) {
            throw new Error('LAST_ADMIN');
          }
        }

        await tx.user.delete({ where: { id } });
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json({
      message: 'Usuario eliminado con éxito',
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'DELETE /api/users',
      notFoundMessage: 'El usuario que intentas eliminar no existe.',
      fallbackMessage: 'Error al eliminar usuario',
    });
  }
}

export async function PUT(req) {
  const { user: currentUser, response } = await requireAdmin();
  if (response) return response;

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Datos inválidos',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, username, email, role, password } = parsed.data;

    if (currentUser.id === id && role !== 'ADMIN') {
      throw new Error('SELF_DEMOTION');
    }

    const updateData = {
      username,
      email,
      role,
    };

    if (password && password.trim() !== '') {
      updateData.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
    }

    const updatedUser = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.user.findUnique({
          where: { id },
          select: { id: true, role: true },
        });

        if (!existing) {
          const err = new Error('USER_NOT_FOUND');
          err.code = 'P2025';
          throw err;
        }

        if (existing.role === 'ADMIN' && role !== 'ADMIN') {
          const adminCount = await tx.user.count({ where: { role: 'ADMIN' } });
          if (adminCount <= 1) {
            throw new Error('LAST_ADMIN');
          }
        }

        return tx.user.update({
          where: { id },
          data: updateData,
          select: {
            id: true,
            username: true,
            email: true,
            role: true,
          },
        });
      },
      { isolationLevel: 'Serializable' }
    );

    return NextResponse.json({
      message: 'Usuario actualizado',
      user: updatedUser,
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'PUT /api/users',
      conflictMessage: 'El usuario o email ya están registrados por otra cuenta.',
      notFoundMessage: 'El usuario que intentas actualizar no existe.',
      fallbackMessage: 'Error al actualizar usuario',
    });
  }
}