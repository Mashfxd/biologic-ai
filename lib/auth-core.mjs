export function createAuthHelpers({ prisma, getCookies, verifyToken, jsonResponse }) {
  async function getSessionUser() {
    const cookieStore = await getCookies();
    const token = cookieStore.get('biologic_session')?.value;

    if (!token) return null;

    const payload = await verifyToken(token);
    if (!Number.isSafeInteger(payload?.id) || payload.id <= 0) return null;

    return prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, username: true, role: true },
    });
  }

  async function requireAuth() {
    const user = await getSessionUser();

    if (!user) {
      return {
        user: null,
        response: jsonResponse({ error: 'No autorizado' }, { status: 401 }),
      };
    }

    return { user, response: null };
  }

  async function requireAdmin() {
    const { user, response } = await requireAuth();

    if (response) {
      return { user: null, response };
    }

    if (user.role !== 'ADMIN') {
      return {
        user: null,
        response: jsonResponse(
          { error: 'Acceso prohibido. Se requiere rol administrador.' },
          { status: 403 }
        ),
      };
    }

    return { user, response: null };
  }

  return { getSessionUser, requireAuth, requireAdmin };
}
