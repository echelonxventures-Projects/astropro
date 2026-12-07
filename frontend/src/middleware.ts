import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_ROUTES = [
  '/',
  '/about',
  '/consultants',
  '/pricing',
  '/contact',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/2fa-setup',
  '/2fa-verify',
  '/auth', // OAuth callback routes (e.g. /auth/callback)
];

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPublicRoute = PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  // Auth token is stored in httpOnly cookies; the middleware checks for the
  // presence of the access-token cookie only (it cannot read the value).
  const hasAuthCookie = request.cookies.has('access_token');

  // Authenticated users should not see the auth pages.
  if (hasAuthCookie && (pathname.startsWith('/login') || pathname.startsWith('/register'))) {
    return NextResponse.redirect(new URL('/user', request.url));
  }

  // Unauthenticated users are sent to login, preserving the target page.
  if (!hasAuthCookie && !isPublicRoute && !pathname.startsWith('/api/')) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};