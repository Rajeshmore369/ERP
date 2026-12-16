import { NextRequest, NextResponse } from 'next/server';

const API_ORIGIN = (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');

async function proxyToNestApi(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const joinedPath = (path || []).map(encodeURIComponent).join('/');
  const search = req.nextUrl.search || '';
  const targetUrl = `${API_ORIGIN}/api/v1/${joinedPath}${search}`;

  const rawHost = req.headers.get('host') || 'demo-auto.localhost';
  const hostOnly = rawHost.split(':')[0].trim().toLowerCase();
  const tenantDomain =
    req.headers.get('x-tenant-domain') ||
    (hostOnly === 'localhost' || hostOnly === '127.0.0.1' ? 'demo-auto.localhost' : rawHost);

  const forwardHeaders = new Headers();
  forwardHeaders.set('x-tenant-domain', tenantDomain);

  for (const headerName of [
    'authorization',
    'cookie',
    'content-type',
    'accept',
    'origin',
    'referer',
    'user-agent',
    'x-api-key',
    'x-hub-signature-256',
    'x-razorpay-signature',
  ]) {
    const val = req.headers.get(headerName);
    if (val) {
      forwardHeaders.set(headerName, val);
    }
  }

  const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: hasBody && bodyBuffer && bodyBuffer.byteLength > 0 ? Buffer.from(bodyBuffer) : undefined,
      redirect: 'manual',
    });

    const responseHeaders = new Headers();
    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === 'transfer-encoding' || lower === 'content-encoding' || lower === 'content-length') {
        return;
      }
      if (lower !== 'set-cookie') {
        responseHeaders.set(key, value);
      }
    });

    const setCookies =
      typeof (upstream.headers as any).getSetCookie === 'function'
        ? (upstream.headers as any).getSetCookie()
        : upstream.headers.get('set-cookie')
        ? [upstream.headers.get('set-cookie')!]
        : [];
    for (const sc of setCookies) {
      responseHeaders.append('set-cookie', sc);
    }

    const resBody = await upstream.arrayBuffer();
    return new NextResponse(resBody, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        title: 'API Upstream Unavailable',
        code: 'API_UNAVAILABLE',
        detail: `Could not reach Campus ERP API at ${API_ORIGIN} (${err?.cause?.message || err?.message || 'connection failed'}).`,
      },
      { status: 502 }
    );
  }
}

export const GET = proxyToNestApi;
export const POST = proxyToNestApi;
export const PUT = proxyToNestApi;
export const PATCH = proxyToNestApi;
export const DELETE = proxyToNestApi;
