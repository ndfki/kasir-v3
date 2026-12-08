import React, { useState, useEffect, useCallback } from 'react';
import { 
  LogIn, 
  UserCheck, 
  AlertCircle, 
  Clock, 
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  User,
  Hash,
  GraduationCap,
  Wifi,
  WifiOff,
  RefreshCw,
  Gauge
} from 'lucide-react';
import { GreenMartUser, CashierShiftType } from '../types';
import {
  runNetworkBenchmark,
  NetworkBenchmarkResult,
  NETWORK_BENCHMARK_THRESHOLDS
} from '../utils/networkBenchmark';

interface GreenMartLoginProps {
  onLoginSuccess: (user: GreenMartUser, makeActiveCashier: boolean, shift: CashierShiftType) => void;
}

export const GreenMartLogin: React.FC<GreenMartLoginProps> = ({ onLoginSuccess }) => {
  const [name, setName] = useState('');
  const [nis, setNis] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [shift, setShift] = useState<CashierShiftType>('Pagi');
  const [makeActiveCashier, setMakeActiveCashier] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [benchmark, setBenchmark] = useState<NetworkBenchmarkResult>({
    phase: 'testing',
    isAllowed: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pingMs: null,
    speedMbps: null,
    testedAt: '-',
    reason: 'Mengukur ping dan kecepatan jaringan sebelum login...'
  });

  const executeBenchmark = useCallback(async () => {
    setBenchmark(prev => ({
      ...prev,
      phase: 'testing',
      isAllowed: false,
      reason: 'Mengukur ping dan kecepatan jaringan...'
    }));
    const result = await runNetworkBenchmark();
    setBenchmark(result);
  }, []);

  useEffect(() => {
    executeBenchmark();

    const handleOnline = () => {
      executeBenchmark();
    };
    const handleOffline = () => {
      setBenchmark({
        phase: 'blocked',
        isAllowed: false,
        isOnline: false,
        pingMs: null,
        speedMbps: 0,
        testedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }),
        reason: 'Koneksi internet terputus (Offline). Sambungkan jaringan terlebih dahulu.'
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [executeBenchmark]);

  const isTesting = benchmark.phase === 'testing';
  const canLogin = benchmark.isAllowed && benchmark.phase === 'allowed';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!canLogin) {
      setErrorMessage(
        isTesting
          ? 'Harap tunggu benchmark jaringan selesai sebelum masuk ke sistem.'
          : benchmark.reason || 'Akses ditolak karena koneksi internet lambat atau tidak stabil.'
      );
      return;
    }

    const cleanName = name.trim();
    const cleanNis = nis.trim();
    const cleanClass = studentClass.trim();

    if (!cleanName || cleanName.length < 2) {
      setErrorMessage('Silakan masukkan Nama Lengkap Anda (minimal 2 karakter).');
      return;
    }

    if (!cleanNis || cleanNis.length < 3) {
      setErrorMessage('Silakan masukkan NIS (Nomor Induk Siswa) yang valid.');
      return;
    }

    if (!cleanClass || cleanClass.length < 2) {
      setErrorMessage('Silakan masukkan Kelas Petugas Kasir (contoh: XII BDP 1 atau XI AKL 2).');
      return;
    }

    const newUser: GreenMartUser = {
      name: cleanName,
      nis: cleanNis,
      studentClass: cleanClass,
      role: 'kasir',
      loginTime: new Date().toISOString()
    };

    onLoginSuccess(newUser, makeActiveCashier, shift);
  };

  const handleQuickLogin = (demoName: string, demoNis: string, demoClass: string, demoShift: CashierShiftType) => {
    if (!canLogin) {
      setErrorMessage(
        isTesting
          ? 'Benchmark jaringan masih berjalan. Mohon tunggu sebentar.'
          : benchmark.reason || 'Login cepat dinonaktifkan karena koneksi internet belum memenuhi syarat.'
      );
      return;
    }

    onLoginSuccess({
      name: demoName,
      nis: demoNis,
      studentClass: demoClass,
      role: 'kasir',
      loginTime: new Date().toISOString()
    }, true, demoShift);
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-3 sm:p-4 text-slate-100">
      <div className="relative w-full max-w-sm sm:max-w-md z-10">
        
        {/* Brand Card Header - Compact */}
        <div className="text-center mb-3">
          <div className="inline-flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white p-1.5 shadow-md border-2 border-emerald-400 mb-2">
            <img 
              src="/assets/aistudio/GM_Logo-ai_f89efb6e.png" 
              alt="GreenMart Logo" 
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex items-center justify-center gap-1.5">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              GreenMart
            </h1>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500 text-slate-950 uppercase tracking-wider">
              POS Kasir
            </span>
          </div>

          <p className="text-[11px] text-emerald-300/80 font-medium mt-0.5">
            Sistem Kasir Barcode &amp; Rekap Statistik Koperasi
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold mt-1.5">
            <Clock className="w-3 h-3 text-emerald-400" />
            <span>Jam Operasional: 07:00 - 15:30 WIB</span>
          </div>
        </div>

        {/* Login Main Box */}
        <div className="bg-slate-900 border border-slate-700/90 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
          
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              <span>Login Petugas Kasir</span>
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 border border-emerald-800 font-semibold whitespace-nowrap">
              Sesi Aktif
            </span>
          </div>

          {/* Compact Network Benchmark Card */}
          <div
            className={`rounded-xl border p-2.5 transition-colors ${
              isTesting
                ? 'bg-slate-800/80 border-slate-600'
                : canLogin
                ? 'bg-emerald-950/50 border-emerald-600/60'
                : 'bg-rose-950/60 border-rose-500/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                {isTesting ? (
                  <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                ) : canLogin ? (
                  <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-[11px] font-extrabold leading-tight ${
                        isTesting
                          ? 'text-sky-300'
                          : canLogin
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {isTesting
                        ? 'Menguji Jaringan...'
                        : canLogin
                        ? 'Diizinkan Masuk'
                        : 'Akses Ditolak: Internet Lambat'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={executeBenchmark}
                disabled={isTesting}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed border border-slate-600 text-slate-200 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${isTesting ? 'animate-spin text-sky-400' : 'text-emerald-400'}`} />
                <span>Uji Ulang</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 mt-2">
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 px-2 py-1">
                <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Ping
                </span>
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    benchmark.pingMs === null
                      ? 'text-slate-400'
                      : benchmark.pingMs < NETWORK_BENCHMARK_THRESHOLDS.maxPingMs
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {benchmark.pingMs !== null ? `${benchmark.pingMs} ms` : '-- ms'}
                </span>
              </div>

              <div className="rounded-lg bg-slate-900/80 border border-slate-800 px-2 py-1">
                <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Kecepatan
                </span>
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    benchmark.speedMbps === null
                      ? 'text-slate-400'
                      : benchmark.speedMbps >= NETWORK_BENCHMARK_THRESHOLDS.minSpeedMbps
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {benchmark.speedMbps !== null ? `${benchmark.speedMbps.toFixed(2)} Mbps` : '-- Mbps'}
                </span>
              </div>

              <div className="rounded-lg bg-slate-900/80 border border-slate-800 px-2 py-1 flex flex-col justify-center">
                <span className="block text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Status Izin
                </span>
                <span
                  className={`text-[10.5px] font-bold flex items-center gap-1 ${
                    isTesting
                      ? 'text-sky-300'
                      : canLogin
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {canLogin ? (
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{isTesting ? 'Menguji' : canLogin ? 'Lolos' : 'Diblokir'}</span>
                </span>
              </div>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] leading-snug">
              <span className={`${canLogin ? 'text-emerald-200/80' : isTesting ? 'text-slate-300' : 'text-rose-200'}`}>
                {benchmark.reason}
              </span>
            </div>
            <p className="text-[9.5px] font-mono text-slate-400 mt-1">
              Syarat: Ping &lt; {NETWORK_BENCHMARK_THRESHOLDS.maxPingMs} ms &middot; Min. {NETWORK_BENCHMARK_THRESHOLDS.minSpeedMbps.toFixed(1)} Mbps
            </p>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-2.5">
            
            {/* Input Nama */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1">
                <User className="w-3 h-3 text-emerald-400" />
                <span>Nama Lengkap Kasir</span>
                <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Dewi Sartika"
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white placeholder-slate-500 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors"
              />
            </div>

            {/* 2-Column Grid: NIS & Kelas */}
            <div className="grid grid-cols-2 gap-2">
              
              {/* Input NIS */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1 truncate">
                  <Hash className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>NIS</span>
                  <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={nis}
                  onChange={(e) => setNis(e.target.value)}
                  placeholder="20241001"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white font-mono placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors"
                />
              </div>

              {/* Input Kelas */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1 truncate">
                  <GraduationCap className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>Kelas</span>
                  <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder="XII BDP 1"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-white placeholder-slate-500 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors"
                />
              </div>

            </div>

            {/* Shift Duty Option */}
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between">
                <label className="block text-[10px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-400" />
                  <span>Shift Jaga (07:00 - 15:30 WIB)</span>
                </label>
                <span className="text-[9.5px] font-mono text-emerald-400 font-bold">
                  Operasional
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { shift: 'Pagi' as CashierShiftType, label: 'Pagi', time: '07:00-11:30' },
                  { shift: 'Siang' as CashierShiftType, label: 'Siang', time: '11:30-15:30' },
                  { shift: 'Full Day' as CashierShiftType, label: 'Full Day', time: '07:00-15:30' }
                ].map((s) => (
                  <button
                    key={s.shift}
                    type="button"
                    onClick={() => setShift(s.shift)}
                    className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold transition-colors border cursor-pointer text-center flex flex-col items-center justify-center ${
                      shift === s.shift
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                        : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className={`text-[9px] font-mono ${shift === s.shift ? 'text-emerald-100 font-bold' : 'text-slate-500'}`}>
                      {s.time}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Set as Active Cashier Toggle */}
            <div className="pt-0.5">
              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-800/50 border border-slate-700/60 cursor-pointer hover:bg-slate-800 transition-colors">
                <input
                  type="checkbox"
                  checked={makeActiveCashier}
                  onChange={(e) => setMakeActiveCashier(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-emerald-500 bg-slate-700 border-slate-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] font-medium text-slate-200">
                  Tugaskan sebagai kasir aktif pada struk &amp; laporan
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={!canLogin}
              className={`w-full mt-1 py-2.5 px-4 rounded-xl font-extrabold text-xs transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                canLogin
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 cursor-pointer'
                  : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
              }`}
            >
              {canLogin ? <LogIn className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />}
              <span>
                {isTesting
                  ? 'Menguji Koneksi Jaringan...'
                  : canLogin
                  ? 'Masuk ke Sistem Kasir'
                  : 'Login Diblokir (Internet Lambat)'}
              </span>
              {canLogin && <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
            </button>

            {/* Streamlined Quick Demo Login Row */}
            <div className="pt-2 border-t border-slate-800 text-center space-y-1">
              <p className="text-[10px] text-slate-400">Pilih akun kasir cepat:</p>
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={!canLogin}
                  onClick={() => handleQuickLogin('Kasir Utama', '20249999', 'Koperasi', 'Full Day')}
                  className="px-2 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-600/50 text-emerald-300 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  ⚡ Kasir Utama
                </button>
                <button
                  type="button"
                  disabled={!canLogin}
                  onClick={() => handleQuickLogin('Dewi Sartika', '20241001', 'XII BDP 1', 'Pagi')}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Dewi S. (XII BDP)
                </button>
                <button
                  type="button"
                  disabled={!canLogin}
                  onClick={() => handleQuickLogin('Budi Santoso', '20241002', 'XI AKL 2', 'Siang')}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Budi S. (XI AKL)
                </button>
              </div>
            </div>

          </form>

        </div>

        {/* System Info Footer */}
        <div className="mt-3 text-center text-xs text-slate-400 space-y-0.5">
          <div className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-medium text-slate-400 text-[11px]">Sistem Kasir Mandiri &amp; Terenkripsi</span>
          </div>
          <p className="text-[10px] text-slate-500">
            GreenMart POS &bull; Koperasi Siswa &bull; Kab. Batang
          </p>
        </div>

      </div>

    </div>
  );
};
