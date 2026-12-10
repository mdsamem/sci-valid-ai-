import { NextResponse, type NextRequest } from "next/server";

// Comprobación optimista en el edge: solo mira si hay cookie de sesión.
// La validación real (BD) la hacen el layout de (app) y cada handler de API.
const PROTECTED = ["/dashboard", "/analyses", "/library", "/compare", "/settings"];
const COOKIES = ["__Host-scivalid_session", "scivalid_session"];

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (COOKIES.some((c) => req.cookies.has(c))) {
    // El layout usa la ruta para volver aquí tras iniciar sesión si la cookie ya no es válida.
    const headers = new Headers(req.headers);
    headers.set("x-pathname", pathname + search);
    return NextResponse.next({ request: { headers } });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/dashboard/:path*", "/analyses/:path*", "/library/:path*", "/compare/:path*", "/settings/:path*", "/thesis/:path*", "/thesis"] };
