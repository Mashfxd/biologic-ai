import { NextResponse } from 'next/server';
import { getSessionUser } from './lib/auth';
import { verifyToken } from './lib/jwt';

const publicApiRoutes = [
  '/api/users/login',
  '/api/users/logout',
  '/api/healthcheck',
];

export async function proxy(request) {
  const { pathname } = request.nextUrl;

  if (publicApiRoutes.includes(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get('biologic_session')?.value;

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    return NextResponse.redirect(new URL('/', request.url));
  }

  // For API routes, verify token cryptographically at the proxy layer;
  // each route handler performs the fresh DB authorization check via requireAuth/requireAdmin
  // avoiding duplicate DB lookups per request.
  if (pathname.startsWith('/api/')) {
    const payload = await verifyToken(token);
    if (!Number.isSafeInteger(payload?.id) || payload.id <= 0) {
      return NextResponse.json(
        { error: 'Token inválido o expirado' },
        { status: 401 }
      );
    }

    return NextResponse.next();
  }

  // For page navigations, verify fresh role in DB so demoted/deleted users
  // are redirected immediately without rendering protected shells.
  const sessionUser = await getSessionUser();

  if (!sessionUser) {
    const redirectResponse = NextResponse.redirect(new URL('/', request.url));
    redirectResponse.cookies.delete('biologic_session');
    return redirectResponse;
  }

  if (pathname.startsWith('/users') && sessionUser.role !== 'ADMIN') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/animals/:path*',
    '/production/:path*',
    '/health/:path*',
    '/feeding/:path*',
    '/growth/:path*',
    '/users/:path*',

    '/api/animals/:path*',
    '/api/users/:path*',
    '/api/health/:path*',
    '/api/feeding/:path*',
    '/api/growth/:path*',
    '/api/production/:path*',
    '/api/metrics/:path*',
    '/api/notifications/:path*',
    '/api/ai/:path*',
  ],
};
