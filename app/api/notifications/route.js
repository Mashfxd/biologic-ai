import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getSystemAlerts } from '@/lib/alerts-server';
import { handleApiError } from '@/lib/api-errors';

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    const data = await getSystemAlerts();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/notifications',
      fallbackMessage: 'No se pudieron cargar las alertas del sistema',
    });
  }
}
