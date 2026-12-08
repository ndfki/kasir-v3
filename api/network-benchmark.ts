export const config = {
  runtime: 'edge',
};

const MAX_BENCHMARK_BYTES = 262144; // 256 KB ceiling
const DEFAULT_BENCHMARK_BYTES = 196608; // 192 KB lightweight payload

// Pre-allocated incompressible xorshift32 byte payload per Edge isolate
const BENCHMARK_BUFFER = new Uint8Array(MAX_BENCHMARK_BYTES);
(() => {
  let seed = 0x9e3779b9;
  for (let i = 0; i < MAX_BENCHMARK_BYTES; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    BENCHMARK_BUFFER[i] = (seed >>> 0) & 0xff;
  }
})();

const BASE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Accept',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Benchmark-Probe': 'greenmart-v1',
};

export default function handler(request: Request): Response {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: BASE_HEADERS });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: BASE_HEADERS });
  }

  const url = new URL(request.url);
  const requested = Number(url.searchParams.get('size'));
  const byteSize = Number.isFinite(requested)
    ? Math.min(MAX_BENCHMARK_BYTES, Math.max(32768, Math.floor(requested)))
    : DEFAULT_BENCHMARK_BYTES;

  const slice = request.method === 'HEAD' ? null : BENCHMARK_BUFFER.subarray(0, byteSize);

  return new Response(slice, {
    status: 200,
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'application/octet-stream',
      'X-Benchmark-Bytes': String(byteSize),
      'Content-Length': String(byteSize),
    },
  });
}
