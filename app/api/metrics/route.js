import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getMetrics } from '@/lib/metrics';
import { handleApiError } from '@/lib/api-errors';

export async function GET() {
  const { response } = await requireAuth();
  if (response) return response;

  try {
    return NextResponse.json(await getMetrics());
  } catch (error) {
    return handleApiError(error, {
      route: 'GET /api/metrics',
      fallbackMessage: 'No se pudo cargar el dashboard',
    });
  }
}
