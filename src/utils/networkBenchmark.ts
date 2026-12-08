export const NETWORK_BENCHMARK_THRESHOLDS = {
  maxPingMs: 300,
  minSpeedMbps: 1.0
} as const;

export type BenchmarkPhase = 'testing' | 'allowed' | 'blocked';
export type BenchmarkSource = 'api' | 'edge-static';

export interface NetworkBenchmarkResult {
  phase: BenchmarkPhase;
  isAllowed: boolean;
  isOnline: boolean;
  pingMs: number | null;
  speedMbps: number | null;
  reason: string;
  testedAt: string;
  source?: BenchmarkSource;
}

function isHtmlResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

async function pingUrl(
  url: string,
  method: 'GET' | 'HEAD',
  requireJson: boolean,
  timeoutMs = 3500
): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      method,
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (isHtmlResponse(res)) {
      throw new Error('Unexpected HTML fallback');
    }
    if (requireJson && !ct.includes('application/json')) {
      throw new Error(`Unexpected content-type: ${ct || 'unknown'}`);
    }
    if (method === 'GET') {
      await res.text();
    }
    return Math.max(1, Math.round(performance.now() - start));
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAndMeasurePings(): Promise<{ avgPing: number; source: BenchmarkSource }> {
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // Tier 1: Express or Vercel Edge /api/health
  try {
    await pingUrl(`/api/health?ping=${nonce}-0`, 'GET', true, 3500);
    const p1 = await pingUrl(`/api/health?ping=${nonce}-1`, 'GET', true, 3500);
    const p2 = await pingUrl(`/api/health?ping=${nonce}-2`, 'GET', true, 3500);
    return {
      avgPing: Math.round((p1 + p2) / 2),
      source: 'api'
    };
  } catch (apiErr: any) {
    // Only fall back to static Edge probe if API route is absent/incompatible, not if user aborted due to total timeout
    const msg = String(apiErr?.message || '');
    const isRouteUnavailable =
      msg.includes('HTTP 404') ||
      msg.includes('HTTP 405') ||
      msg.includes('HTML fallback') ||
      msg.includes('Unexpected content-type');

    if (!isRouteUnavailable && apiErr?.name === 'AbortError') {
      throw apiErr;
    }
  }

  // Tier 2: Static Edge CDN binary probe (/network-probe.bin HEAD)
  await pingUrl(`/network-probe.bin?ping=${nonce}-0`, 'HEAD', false, 3500);
  const s1 = await pingUrl(`/network-probe.bin?ping=${nonce}-1`, 'HEAD', false, 3500);
  const s2 = await pingUrl(`/network-probe.bin?ping=${nonce}-2`, 'HEAD', false, 3500);
  return {
    avgPing: Math.round((s1 + s2) / 2),
    source: 'edge-static'
  };
}

async function downloadProbe(url: string, timeoutMs = 8000): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    if (isHtmlResponse(res)) {
      throw new Error('Unexpected HTML fallback');
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 32768) {
      throw new Error(`Payload too small (${buf.byteLength} bytes)`);
    }
    const elapsedSec = Math.max(0.001, (performance.now() - start) / 1000);
    const mbps = (buf.byteLength * 8) / (elapsedSec * 1_000_000);
    return Math.round(mbps * 100) / 100;
  } finally {
    clearTimeout(timer);
  }
}

async function timedSpeedProbe(
  preferredSource: BenchmarkSource,
  byteSize = 196608,
  timeoutMs = 8000
): Promise<{ speedMbps: number; source: BenchmarkSource }> {
  const t = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (preferredSource === 'api') {
    try {
      const speedMbps = await downloadProbe(`/api/network-benchmark?size=${byteSize}&t=${t}`, timeoutMs);
      return { speedMbps, source: 'api' };
    } catch (apiErr: any) {
      if (apiErr?.name === 'AbortError') {
        throw apiErr;
      }
      // Fall back to static Edge probe if API binary endpoint isn't reachable
    }
  }

  const speedMbps = await downloadProbe(`/network-probe.bin?t=${t}`, timeoutMs);
  return { speedMbps, source: 'edge-static' };
}

export async function runNetworkBenchmark(): Promise<NetworkBenchmarkResult> {
  const testedAt = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      phase: 'blocked',
      isAllowed: false,
      isOnline: false,
      pingMs: null,
      speedMbps: 0,
      reason: 'Perangkat sedang offline. Sambungkan internet untuk melanjutkan login.',
      testedAt
    };
  }

  try {
    const { avgPing, source: pingSource } = await resolveAndMeasurePings();
    const { speedMbps, source: speedSource } = await timedSpeedProbe(pingSource, 196608, 8000);

    const pingOk = avgPing < NETWORK_BENCHMARK_THRESHOLDS.maxPingMs;
    const speedOk = speedMbps >= NETWORK_BENCHMARK_THRESHOLDS.minSpeedMbps;
    const isAllowed = pingOk && speedOk;

    let reason = 'Koneksi internet cepat dan stabil. Akses login diizinkan.';
    if (!pingOk && !speedOk) {
      reason = `Akses ditolak: Ping tinggi (${avgPing} ms) & kecepatan lambat (${speedMbps.toFixed(2)} Mbps).`;
    } else if (!pingOk) {
      reason = `Akses ditolak: Ping ${avgPing} ms melebihi batas maksimal ${NETWORK_BENCHMARK_THRESHOLDS.maxPingMs} ms.`;
    } else if (!speedOk) {
      reason = `Akses ditolak: Kecepatan ${speedMbps.toFixed(2)} Mbps di bawah minimal ${NETWORK_BENCHMARK_THRESHOLDS.minSpeedMbps.toFixed(1)} Mbps.`;
    }

    return {
      phase: isAllowed ? 'allowed' : 'blocked',
      isAllowed,
      isOnline: true,
      pingMs: avgPing,
      speedMbps,
      reason,
      testedAt,
      source: speedSource
    };
  } catch (err: any) {
    return {
      phase: 'blocked',
      isAllowed: false,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false,
      pingMs: null,
      speedMbps: null,
      reason: `Akses ditolak: Pengujian koneksi gagal (${err?.name === 'AbortError' ? 'waktu tunggu habis / internet sangat lambat' : 'jaringan tidak merespons'}).`,
      testedAt
    };
  }
}
