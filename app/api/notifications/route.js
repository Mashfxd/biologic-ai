import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError } from '@/lib/api-errors';

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const recentAlerts = await prisma.healthLog.findMany({
      take: 5,
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      include: {
        animal: {
          select: {
            id: true,
            name: true,
            litterCode: true,
          },
        },
      },
    });

    return NextResponse.json({ alertasRecientes: recentAlerts });
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/notifications',
      fallbackMessage: 'No se pudieron cargar las notificaciones',
    });
  }
}
