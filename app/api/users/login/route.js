import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { createToken } from '@/lib/jwt';
import { loginSchema } from '@/lib/validations';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit.mjs';
import { handleApiError, rateLimitResponse } from '@/lib/api-errors';

const loginLimiter = createRateLimiter({
  prefix: 'login',
  limit: 5,
  windowMs: 15 * 60 * 1000,
});

export async function POST(req) {
  try {
    const clientIp = getClientIp(req);
    const rate = await loginLimiter.check(clientIp);
    if (!rate.allowed) {
      return rateLimitResponse(
        rate,
        `Demasiados intentos de inicio de sesión. Intenta nuevamente en ${rate.retryAfterSeconds} segundos.`
      );
    }

    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos de inicio de sesión inválidos' },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        password: true,
        role: true,
        email: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Credenciales inválidas' },
        { status: 401 }
      );
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'Credenciales inválidas' },
        { status: 401 }
      );
    }

    const token = await createToken({
      id: user.id,
      username: user.username,
      role: user.role,
    });

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          email: user.email,
        },
      },
      { status: 200 }
    );

    response.cookies.set({
      name: 'biologic_session',
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    return handleApiError(error, {
      route: 'POST /api/users/login',
      fallbackMessage: 'Ocurrió un error interno al procesar el inicio de sesión',
    });
  }
}