import { NextRequest, NextResponse } from 'next/server';
import { JOBPILOT_API_BASE_URL } from '@/lib/api';

export const dynamic = 'force-dynamic';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function buildTargetUrl(request: NextRequest) {
  const incoming = new URL(request.url);
  const path = incoming.pathname.replace(/^\/api\/jobpilot/, '') || '/';
  const backendPath = path.endsWith('/') ? path : `${path}/`;
  return `${JOBPILOT_API_BASE_URL}${backendPath}${incoming.search}`;
}

function forwardHeaders(request: NextRequest) {
  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'host' || lower === 'content-length') continue;
    if (['authorization', 'content-type', 'accept'].includes(lower)) {
      headers.set(key, value);
    }
  }
  return headers;
}

function responseHeaders(response: Response) {
  const headers = new Headers();
  for (const [key, value] of response.headers.entries()) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'content-length') continue;
    if (['content-type', 'content-disposition', 'cache-control'].includes(lower)) {
      headers.set(key, value);
    }
  }
  return headers;
}

async function proxy(request: NextRequest) {
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const response = await fetch(buildTargetUrl(request), {
    method: request.method,
    headers: forwardHeaders(request),
    body: hasBody ? await request.arrayBuffer() : undefined,
    cache: 'no-store',
  });

  return new NextResponse(await response.arrayBuffer(), {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders(response),
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
