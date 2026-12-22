import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: 'ok', database: 'connected', timestamp },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        route: 'GET /api/healthcheck',
        timestamp,
        message: error?.message || 'Database healthcheck failed',
      })
    );
    return NextResponse.json(
      { status: 'degraded', database: 'unreachable', timestamp },
      { status: 503 }
    );
  }
}
