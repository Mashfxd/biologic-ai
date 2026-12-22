import { cache } from 'react';
import prisma from '@/lib/prisma';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyToken } from '@/lib/jwt';
import { createAuthHelpers } from '@/lib/auth-core.mjs';

const authHelpers = createAuthHelpers({
  prisma,
  getCookies: cookies,
  verifyToken,
  jsonResponse: NextResponse.json,
});

export const getSessionUser = cache(authHelpers.getSessionUser);
export const requireAuth = authHelpers.requireAuth;
export const requireAdmin = authHelpers.requireAdmin;