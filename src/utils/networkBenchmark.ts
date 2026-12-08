export const NETWORK_BENCHMARK_THRESHOLDS = {
  maxPingMs: 300,
  minSpeedMbps: 1.0
} as const;

export type BenchmarkPhase = 'testing' | 'allowed' | 'blocked';

export interface NetworkBenchmarkResult {
  phase: BenchmarkPhase;
  isAllowed: boolean;
  isOnline: boolean;
  pingMs: number | null;
  speedMbps: number | null;
  reason: string;
  testedAt: string;
}

async function timedPingProbe(timeoutMs = 3000): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(`/api/health?ping=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await res.text();
    return Math.max(1, Math.round(performance.now() - start));
  } finally {
    clearTimeout(timer);
  }
}

async function timedSpeedProbe(byteSize = 196608, timeoutMs = 8000): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(`/api/network-benchmark?size=${byteSize}&t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    const elapsedSec = Math.max(0.001, (performance.now() - start) / 1000);
    const bytes = Math.max(buf.byteLength, 1);
    const mbps = (bytes * 8) / (elapsedSec * 1_000_000);
    return Math.round(mbps * 100) / 100;
  } finally {
    clearTimeout(timer);
  }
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
    // 3 lightweight pings; ignore first cold-connect spike if later 2 succeed
    const pings: number[] = [];
    for (let i = 0; i < 3; i++) {
      const rtt = await timedPingProbe(3500);
      pings.push(rtt);
    }

    const steadyPings = pings.length >= 3 ? pings.slice(1) : pings;
    const avgPing = Math.round(
      steadyPings.reduce((sum, val) => sum + val, 0) / steadyPings.length
    );

    // Lightweight 192KB throughput test
    const speedMbps = await timedSpeedProbe(196608, 8000);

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
      testedAt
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
