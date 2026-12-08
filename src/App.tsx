import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  Info,
  X
} from 'lucide-react';
import { 
  GreenMartProduct, 
  GreenMartTransaction,
  GreenMartUser,
  CashierProfile,
  CashierDutyLog,
  CashierShiftType
} from './types';
import { 
  initialGreenMartProducts, 
  initialGreenMartTransactions 
} from './data/greenmartData';
import { GreenMartNavbar, GreenMartTab, SheetsSyncStatus } from './components/GreenMartNavbar';
import { GreenMartLogin } from './components/GreenMartLogin';
import { GreenMartConfirmModal } from './components/GreenMartConfirmModal';
import {
  getGoogleSheetsConfig,
  syncToGoogleSheetsWebhook,
  computeSyncSnapshot,
  GoogleSheetsConfig,
  SHEETS_CONFIG_EVENT,
  SyncTriggerType
} from './utils/googleSheetsSync';
import { 
  loadAuthUser, 
  saveAuthUser, 
  clearAuthUser, 
  loadCashiersRoster, 
  saveCashiersRoster, 
  loadActiveCashier, 
  setActiveCashier, 
  loadDutyHistory, 
  ensureUserInRoster 
} from './utils/cashierManager';

// Code-split heavy tabs & modals so login and initial POS bundle stay lightweight
const GreenMartCashier = lazy(() =>
  import('./components/GreenMartCashier').then(m => ({ default: m.GreenMartCashier }))
);
const GreenMartInventory = lazy(() =>
  import('./components/GreenMartInventory').then(m => ({ default: m.GreenMartInventory }))
);
const GreenMartTransactionHistory = lazy(() =>
  import('./components/GreenMartTransactionHistory').then(m => ({ default: m.GreenMartTransactionHistory }))
);
const GreenMartStatisticsDashboard = lazy(() =>
  import('./components/GreenMartStatisticsDashboard').then(m => ({ default: m.GreenMartStatisticsDashboard }))
);
const GreenMartDeployModal = lazy(() =>
  import('./components/GreenMartDeployModal').then(m => ({ default: m.GreenMartDeployModal }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal }))
);
const GreenMartCashierDutyModal = lazy(() =>
  import('./components/GreenMartCashierDutyModal').then(m => ({ default: m.GreenMartCashierDutyModal }))
);
const GreenMartGoogleSheetsModal = lazy(() =>
  import('./components/GreenMartGoogleSheetsModal').then(m => ({ default: m.GreenMartGoogleSheetsModal }))
);

const PRODUCTS_STORAGE_KEY = 'greenmart_products_v2';
const TRANSACTIONS_STORAGE_KEY = 'greenmart_transactions_v2';
const LITE_MODE_STORAGE_KEY = 'greenmart_lite_mode_v1';

const TabLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-16">
    <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
      <span>Memuat modul halaman...</span>
    </div>
  </div>
);

export default function App() {
  // Load products from localStorage or use rich initial supermarket catalog
  const [products, setProducts] = useState<GreenMartProduct[]>(() => {
    try {
      const saved = localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to load products from storage:', e);
    }
    return initialGreenMartProducts;
  });

  // Load transactions from localStorage or use initial transactions
  const [transactions, setTransactions] = useState<GreenMartTransaction[]>(() => {
    try {
      const saved = localStorage.getItem(TRANSACTIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Failed to load transactions from storage:', e);
    }
    return initialGreenMartTransactions;
  });

  // Persist products
  useEffect(() => {
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch (e) {
      console.warn('Failed to save products:', e);
    }
  }, [products]);

  // Persist transactions
  useEffect(() => {
    try {
      localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions));
    } catch (e) {
      console.warn('Failed to save transactions:', e);
    }
  }, [transactions]);

  // Active View Tab
  const [activeTab, setActiveTab] = useState<GreenMartTab>('cashier');

  // Modals
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isCashierDutyModalOpen, setIsCashierDutyModalOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isGoogleSheetsModalOpen, setIsGoogleSheetsModalOpen] = useState(false);

  // User Authentication & Cashier Shift State
  const [currentUser, setCurrentUser] = useState<GreenMartUser | null>(loadAuthUser);
  const [activeCashier, setActiveCashierState] = useState<CashierProfile>(loadActiveCashier);
  const [roster, setRoster] = useState<CashierProfile[]>(loadCashiersRoster);
  const [dutyLogs, setDutyLogs] = useState<CashierDutyLog[]>(loadDutyHistory);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Lightweight / Hemat Animasi Mode
  const [isLiteMode, setIsLiteMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LITE_MODE_STORAGE_KEY);
      if (saved !== null) return saved === 'true';
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('lite-mode', isLiteMode);
      localStorage.setItem(LITE_MODE_STORAGE_KEY, String(isLiteMode));
    } catch (e) {
      console.warn('Failed to apply lite mode:', e);
    }
  }, [isLiteMode]);

  const handleToggleLiteMode = useCallback(() => {
    setIsLiteMode(prev => {
      const next = !prev;
      showToast(
        next
          ? 'Mode Ringan diaktifkan (animasi & efek blur dikurangi)'
          : 'Mode Ringan dinonaktifkan',
        'info'
      );
      return next;
    });
  }, [showToast]);

  // Dark Mode
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const savedTheme = localStorage.getItem('greenmart_theme');
      if (savedTheme) return savedTheme === 'dark';
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (isDarkMode) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('greenmart_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('greenmart_theme', 'light');
      }
    } catch (e) {
      console.warn('Failed to toggle dark mode:', e);
    }
  }, [isDarkMode]);

  const handleToggleTheme = useCallback(() => {
    setIsDarkMode(prev => {
      const next = !prev;
      showToast(next ? 'Mode Gelap diaktifkan' : 'Mode Terang diaktifkan', 'info');
      return next;
    });
  }, [showToast]);

  // Unified Google Sheets Auto-Sync Engine (Variable-change 2s debounce + 30s periodic sync)
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>(getGoogleSheetsConfig);
  const [sheetsSyncStatus, setSheetsSyncStatus] = useState<SheetsSyncStatus>(() => {
    const cfg = getGoogleSheetsConfig();
    if (!cfg.autoSyncOnTransaction || !cfg.webhookUrl) return 'idle';
    return cfg.lastSyncStatus === 'success' ? 'synced' : cfg.lastSyncStatus === 'failed' ? 'error' : 'idle';
  });

  useEffect(() => {
    const handleConfigChange = (e: Event) => {
      const custom = e as CustomEvent<GoogleSheetsConfig>;
      const nextCfg = custom.detail || getGoogleSheetsConfig();
      setSheetsConfig(nextCfg);
    };
    window.addEventListener(SHEETS_CONFIG_EVENT, handleConfigChange);
    return () => window.removeEventListener(SHEETS_CONFIG_EVENT, handleConfigChange);
  }, []);

  const syncSnapshot = useMemo(
    () => computeSyncSnapshot(products, transactions),
    [products, transactions]
  );

  const latestSyncDataRef = useRef({
    products,
    transactions,
    syncSnapshot,
    webhookUrl: sheetsConfig.webhookUrl
  });
  latestSyncDataRef.current = {
    products,
    transactions,
    syncSnapshot,
    webhookUrl: sheetsConfig.webhookUrl
  };

  const inFlightSyncRef = useRef(false);
  const lastSyncedHashRef = useRef<string | null>(sheetsConfig.lastSyncHash || null);

  const executeBackgroundSheetsSync = useCallback(async (trigger: SyncTriggerType) => {
    const { products: curProducts, transactions: curTrx, syncSnapshot: curSnap, webhookUrl } =
      latestSyncDataRef.current;

    if (!webhookUrl || !webhookUrl.trim().startsWith('http')) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (inFlightSyncRef.current) return;

    inFlightSyncRef.current = true;
    setSheetsSyncStatus('syncing');

    try {
      const res = await syncToGoogleSheetsWebhook(
        webhookUrl,
        curProducts,
        curTrx,
        curSnap.summaryMetrics,
        trigger,
        curSnap.fingerprint
      );
      if (res.success) {
        lastSyncedHashRef.current = curSnap.fingerprint;
        setSheetsSyncStatus('synced');
      } else {
        setSheetsSyncStatus('error');
      }
    } catch (err) {
      console.warn('Auto-sync Google Sheets error:', err);
      setSheetsSyncStatus('error');
    } finally {
      inFlightSyncRef.current = false;
    }
  }, []);

  // 1) Variable-change detector (stok barang, riwayat transaksi, dan item statistik) with 2s debounce
  useEffect(() => {
    if (!currentUser) return;
    if (!sheetsConfig.autoSyncOnTransaction || !sheetsConfig.webhookUrl.trim()) {
      setSheetsSyncStatus('idle');
      return;
    }

    if (syncSnapshot.fingerprint === lastSyncedHashRef.current) {
      return;
    }

    setSheetsSyncStatus(prev => (prev === 'syncing' ? prev : 'pending'));

    const timer = window.setTimeout(() => {
      executeBackgroundSheetsSync('auto-change');
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    currentUser,
    sheetsConfig.autoSyncOnTransaction,
    sheetsConfig.webhookUrl,
    syncSnapshot.fingerprint,
    executeBackgroundSheetsSync
  ]);

  // 2) 30-second periodic background sync when auto-sync is enabled
  useEffect(() => {
    if (!currentUser) return;
    if (!sheetsConfig.autoSyncOnTransaction || !sheetsConfig.webhookUrl.trim()) {
      return;
    }

    const intervalMs = Math.max(15, sheetsConfig.periodicIntervalSec || 30) * 1000;
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      executeBackgroundSheetsSync('periodic-30s');
    }, intervalMs);

    return () => window.clearInterval(intervalId);
  }, [
    currentUser,
    sheetsConfig.autoSyncOnTransaction,
    sheetsConfig.webhookUrl,
    sheetsConfig.periodicIntervalSec,
    executeBackgroundSheetsSync
  ]);

  // Login handler
  const handleLoginSuccess = useCallback((user: GreenMartUser, makeActiveCashier: boolean, shift: CashierShiftType) => {
    saveAuthUser(user);
    setCurrentUser(user);

    if (makeActiveCashier) {
      const cashierProfile = ensureUserInRoster(user, shift);
      setActiveCashier(cashierProfile);
      setActiveCashierState(cashierProfile);
      setRoster(loadCashiersRoster());
      setDutyLogs(loadDutyHistory());
      showToast(`Selamat bertugas, ${user.name} (NIS: ${user.nis})! Shift ${shift} aktif.`, 'success');
    } else {
      showToast(`Selamat datang, ${user.name} (NIS: ${user.nis})!`, 'success');
    }
  }, [showToast]);

  // Switch active on-duty cashier
  const handleSelectActiveCashier = useCallback((cashier: CashierProfile) => {
    setActiveCashier(cashier);
    setActiveCashierState(cashier);
    setRoster(loadCashiersRoster());
    setDutyLogs(loadDutyHistory());
    showToast(`Kasir bertugas diubah menjadi: ${cashier.name} (Shift ${cashier.shift})`, 'success');
  }, [showToast]);

  // Add new cashier to roster
  const handleAddNewCashier = useCallback((newCashierData: Omit<CashierProfile, 'id' | 'addedAt'>) => {
    const newCashier: CashierProfile = {
      ...newCashierData,
      id: `csh-${Date.now()}`,
      addedAt: new Date().toISOString().split('T')[0]
    };
    setRoster(prev => {
      const updated = [newCashier, ...prev];
      saveCashiersRoster(updated);
      return updated;
    });

    if (newCashierData.isActiveDuty) {
      setActiveCashier(newCashier);
      setActiveCashierState(newCashier);
      setDutyLogs(loadDutyHistory());
    }
    showToast(`Kasir ${newCashier.name} (NIS: ${newCashier.nis}) berhasil ditambahkan ke sistem!`, 'success');
  }, [showToast]);

  // Delete cashier from roster
  const handleDeleteCashier = useCallback((cashierId: string) => {
    setRoster(prev => {
      const updated = prev.filter(c => c.id !== cashierId);
      saveCashiersRoster(updated);
      return updated;
    });
    showToast('Data kasir telah dihapus dari sistem', 'info');
  }, [showToast]);

  // Logout handler
  const handleLogout = useCallback(() => {
    clearAuthUser();
    setCurrentUser(null);
    setIsLogoutConfirmOpen(false);
    showToast('Anda telah berhasil keluar dari sistem kasir.', 'info');
  }, [showToast]);

  // Keyboard Shortcuts Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isModifier = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (isModifier && key === 'k') {
        e.preventDefault();
        setActiveTab('cashier');
        showToast('Beralih ke Layar Kasir POS (Ctrl+K)', 'info');
        return;
      }
      if (isModifier && key === '1') {
        e.preventDefault();
        setActiveTab('cashier');
        return;
      }
      if (isModifier && key === '2') {
        e.preventDefault();
        setActiveTab('inventory');
        return;
      }
      if (isModifier && key === '3') {
        e.preventDefault();
        setActiveTab('history');
        return;
      }
      if (isModifier && key === '4') {
        e.preventDefault();
        setActiveTab('statistics');
        return;
      }
      if (isModifier && key === 'd') {
        e.preventDefault();
        handleToggleTheme();
        return;
      }
      if (isModifier && (key === '/' || key === '?')) {
        e.preventDefault();
        setIsShortcutsOpen(prev => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setIsDeployModalOpen(false);
        setIsShortcutsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleTheme, showToast]);

  // Transaction Completion Handler (Cuts product stock atomically; unified auto-sync watches state snapshot)
  const handleCompleteTransaction = useCallback((newTrx: GreenMartTransaction) => {
    setProducts(prevProducts => {
      return prevProducts.map(prod => {
        const itemSold = newTrx.items.find(i => i.productId === prod.id || i.barcode === prod.barcode);
        if (itemSold) {
          const nextStock = Math.max(0, prod.stock - itemSold.qty);
          return {
            ...prod,
            stock: nextStock,
            updatedAt: new Date().toISOString()
          };
        }
        return prod;
      });
    });

    setTransactions(prev => [newTrx, ...prev]);
    showToast(`Transaksi ${newTrx.invoiceNumber} berhasil! Stok telah dipotong.`, 'success');
  }, [showToast]);

  // Cancel Transaction Handler (Restores product stock)
  const handleCancelTransaction = useCallback((trxId: string) => {
    setTransactions(prev => {
      const trxToCancel = prev.find(t => t.id === trxId);
      if (!trxToCancel) return prev;

      setProducts(prevProducts =>
        prevProducts.map(prod => {
          const itemRestored = trxToCancel.items.find(i => i.productId === prod.id || i.barcode === prod.barcode);
          if (itemRestored) {
            return {
              ...prod,
              stock: prod.stock + itemRestored.qty,
              updatedAt: new Date().toISOString()
            };
          }
          return prod;
        })
      );

      showToast(`Transaksi ${trxToCancel.invoiceNumber} dibatalkan & stok dikembalikan`, 'info');
      return prev.filter(t => t.id !== trxId);
    });
  }, [showToast]);

  // Bulk Delete Transactions Handler
  const handleBulkDeleteTransactions = useCallback((transactionIds: string[], restoreStock: boolean) => {
    if (transactionIds.length === 0) return;
    const count = transactionIds.length;
    const idSet = new Set(transactionIds);

    setTransactions(prev => {
      if (restoreStock) {
        const trxsToDelete = prev.filter(t => idSet.has(t.id));
        const stockRestoreMap = new Map<string, number>();
        trxsToDelete.forEach(trx => {
          trx.items.forEach(item => {
            const key = item.productId || item.barcode;
            stockRestoreMap.set(key, (stockRestoreMap.get(key) || 0) + item.qty);
          });
        });

        setProducts(prevProducts =>
          prevProducts.map(prod => {
            const restoreQty = (stockRestoreMap.get(prod.id) || 0) + (stockRestoreMap.get(prod.barcode) || 0);
            if (restoreQty > 0) {
              return {
                ...prod,
                stock: prod.stock + restoreQty,
                updatedAt: new Date().toISOString()
              };
            }
            return prod;
          })
        );
      }

      return prev.filter(t => !idSet.has(t.id));
    });

    showToast(`${count} transaksi terpilih berhasil dihapus${restoreStock ? ' & stok produk dikembalikan' : ''}`, 'info');
  }, [showToast]);

  // Settle Receivable Transaction Handler (Pelunasan Piutang)
  const handleSettleTransaction = useCallback((
    transactionId: string, 
    settlement: {
      method: 'tunai' | 'qris' | 'transfer';
      amount: number;
      notes?: string;
      cashierName?: string;
    }
  ) => {
    const now = new Date();
    const settledTimeStr = `${now.toISOString().split('T')[0]} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    setTransactions(prev => {
      const target = prev.find(t => t.id === transactionId);
      if (!target) return prev;

      showToast(`Pelunasan Piutang nota ${target.invoiceNumber} (${target.customerName}) BERHASIL! Status & struk resmi otomatis diperbarui menjadi LUNAS.`, 'success');

      return prev.map(t => {
        if (t.id === transactionId) {
          return {
            ...t,
            paymentStatus: 'Lunas',
            settledAt: settledTimeStr,
            settledMethod: settlement.method,
            settledAmount: settlement.amount,
            settledNotes: settlement.notes || `Lunas via ${settlement.method.toUpperCase()}`,
            settledByCashier: settlement.cashierName || 'Kasir Utama',
            cashGiven: Math.max(t.grandTotal, settlement.amount),
            changeAmount: Math.max(0, settlement.amount - t.grandTotal)
          };
        }
        return t;
      });
    });
  }, [showToast]);

  // Product CRUD
  const handleAddProduct = useCallback((newProduct: Omit<GreenMartProduct, 'id'>) => {
    const id = `prod-${Date.now()}`;
    const product: GreenMartProduct = {
      ...newProduct,
      id
    };
    setProducts(prev => [product, ...prev]);
    showToast(`Produk "${product.name}" berhasil ditambahkan ke database`, 'success');
  }, [showToast]);

  const handleUpdateProduct = useCallback((updated: GreenMartProduct) => {
    setProducts(prev => prev.map(p => p.id === updated.id ? updated : p));
    showToast(`Produk "${updated.name}" berhasil diperbarui`, 'success');
  }, [showToast]);

  const handleDeleteProduct = useCallback((productId: string) => {
    setProducts(prev => {
      const found = prev.find(p => p.id === productId);
      showToast(`Produk "${found?.name || ''}" telah dihapus`, 'info');
      return prev.filter(p => p.id !== productId);
    });
  }, [showToast]);

  // Bulk Delete Products Handler
  const handleBulkDeleteProducts = useCallback((productIds: string[]) => {
    if (productIds.length === 0) return;
    const count = productIds.length;
    const idSet = new Set(productIds);
    setProducts(prev => prev.filter(p => !idSet.has(p.id)));
    showToast(`${count} produk berhasil dihapus dari inventori stok`, 'info');
  }, [showToast]);

  const handleRestock = useCallback((productId: string, quantity: number) => {
    setProducts(prev => {
      const found = prev.find(p => p.id === productId);
      showToast(`Stok ${found?.name || ''} ditambah +${quantity} unit`, 'success');
      return prev.map(p => {
        if (p.id === productId) {
          return {
            ...p,
            stock: p.stock + quantity,
            updatedAt: new Date().toISOString()
          };
        }
        return p;
      });
    });
  }, [showToast]);

  // Reconcile Stocks from Stock Opname Audit
  const handleReconcileStocks = useCallback((updatedProducts: GreenMartProduct[]) => {
    setProducts(updatedProducts);
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updatedProducts));
    } catch (e) {
      console.warn('Failed to persist reconciled products:', e);
    }
    showToast(`Berhasil merekonsiliasi stok fisik ke dalam sistem (${updatedProducts.length} barang)!`, 'success');
  }, [showToast]);

  const openDeployModal = useCallback(() => setIsDeployModalOpen(true), []);
  const openShortcutsModal = useCallback(() => setIsShortcutsOpen(true), []);
  const openGoogleSheetsModal = useCallback(() => setIsGoogleSheetsModalOpen(true), []);
  const openCashierDutyModal = useCallback(() => setIsCashierDutyModalOpen(true), []);
  const openLogoutConfirmModal = useCallback(() => setIsLogoutConfirmOpen(true), []);

  // Memoized counters
  const lowStockCount = useMemo(
    () => products.filter(p => p.stock <= p.minStock).length,
    [products]
  );
  
  const totalTransactionsToday = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return transactions.filter(t => t.date === todayStr).length;
  }, [transactions]);

  // Check login authentication
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-900">
        {toast && (
          <div className="fixed top-4 right-4 z-60">
            <div className={`px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white shadow-emerald-600/30'
                : toast.type === 'error'
                ? 'bg-rose-600 text-white shadow-rose-600/30'
                : 'bg-slate-800 text-white dark:bg-slate-700'
            }`}>
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {toast.type === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />}
              {toast.type === 'info' && <Info className="w-4 h-4 shrink-0" />}
              <span>{toast.message}</span>
              <button onClick={() => setToast(null)} className="p-0.5 opacity-80 hover:opacity-100 ml-1">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        <GreenMartLogin onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans transition-colors overflow-x-hidden w-full max-w-full">
      
      {/* Toast Feedback */}
      {toast && (
        <div className="fixed top-4 right-4 z-60">
          <div className={`px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white shadow-emerald-600/30'
              : toast.type === 'error'
              ? 'bg-rose-600 text-white shadow-rose-600/30'
              : 'bg-slate-800 text-white dark:bg-slate-700'
          }`}>
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {toast.type === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 shrink-0" />}
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="p-0.5 opacity-80 hover:opacity-100 ml-1">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Top Navbar */}
      <GreenMartNavbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lowStockCount={lowStockCount}
        totalTransactionsToday={totalTransactionsToday}
        isDarkMode={isDarkMode}
        onToggleTheme={handleToggleTheme}
        isLiteMode={isLiteMode}
        onToggleLiteMode={handleToggleLiteMode}
        sheetsSyncStatus={sheetsSyncStatus}
        autoSyncEnabled={Boolean(sheetsConfig.autoSyncOnTransaction && sheetsConfig.webhookUrl)}
        onOpenDeployModal={openDeployModal}
        onOpenShortcuts={openShortcutsModal}
        onOpenGoogleSheetsModal={openGoogleSheetsModal}
        activeCashier={activeCashier}
        currentUser={currentUser}
        onOpenCashierDutyModal={openCashierDutyModal}
        onLogout={openLogoutConfirmModal}
      />

      {/* Main Content Area (Lazy Code-Split Tabs) */}
      <main className={`max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full min-w-0 flex-1 flex flex-col ${
        activeTab === 'cashier'
          ? 'py-2 sm:py-2.5 lg:h-[calc(100vh-3.75rem)] lg:overflow-hidden'
          : 'py-5 sm:py-7 overflow-x-hidden'
      }`}>
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'cashier' && (
            <GreenMartCashier
              products={products}
              onCompleteTransaction={handleCompleteTransaction}
              onOpenDeployModal={openDeployModal}
              onDeleteProduct={handleDeleteProduct}
              onAddProduct={handleAddProduct}
              activeCashier={activeCashier}
              onOpenCashierModal={openCashierDutyModal}
            />
          )}

          {activeTab === 'inventory' && (
            <GreenMartInventory
              products={products}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onBulkDeleteProducts={handleBulkDeleteProducts}
              onRestock={handleRestock}
              activeCashier={activeCashier}
              onShowToast={showToast}
              onOpenGoogleSheetsModal={openGoogleSheetsModal}
              onReconcileStocks={handleReconcileStocks}
            />
          )}

          {activeTab === 'history' && (
            <GreenMartTransactionHistory
              transactions={transactions}
              onCancelTransaction={handleCancelTransaction}
              onBulkDeleteTransactions={handleBulkDeleteTransactions}
              onSettleTransaction={handleSettleTransaction}
              activeCashier={activeCashier}
              onShowToast={showToast}
              onOpenGoogleSheetsModal={openGoogleSheetsModal}
            />
          )}

          {activeTab === 'statistics' && (
            <GreenMartStatisticsDashboard
              products={products}
              transactions={transactions}
              onShowToast={showToast}
              onOpenGoogleSheetsModal={openGoogleSheetsModal}
            />
          )}
        </Suspense>
      </main>

      {/* Lazy-Mounted Secondary Modals (Loaded Only When Opened) */}
      {isCashierDutyModalOpen && (
        <Suspense fallback={null}>
          <GreenMartCashierDutyModal
            isOpen={isCashierDutyModalOpen}
            onClose={() => setIsCashierDutyModalOpen(false)}
            activeCashier={activeCashier}
            roster={roster}
            dutyLogs={dutyLogs}
            onSelectActiveCashier={handleSelectActiveCashier}
            onAddNewCashier={handleAddNewCashier}
            onDeleteCashier={handleDeleteCashier}
          />
        </Suspense>
      )}

      {/* Logout Confirm Modal */}
      <GreenMartConfirmModal
        isOpen={isLogoutConfirmOpen}
        title="Keluar dari Sistem Kasir?"
        message={`Apakah Anda yakin ingin logout sebagai ${currentUser?.name} (NIS: ${currentUser?.nis})? Sesi login akan ditutup.`}
        confirmLabel="Ya, Logout"
        cancelLabel="Batal"
        variant="warning"
        onConfirm={handleLogout}
        onCancel={() => setIsLogoutConfirmOpen(false)}
      />

      {isDeployModalOpen && (
        <Suspense fallback={null}>
          <GreenMartDeployModal
            isOpen={isDeployModalOpen}
            onClose={() => setIsDeployModalOpen(false)}
            products={products}
            transactions={transactions}
          />
        </Suspense>
      )}

      {isShortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
          />
        </Suspense>
      )}

      {isGoogleSheetsModalOpen && (
        <Suspense fallback={null}>
          <GreenMartGoogleSheetsModal
            isOpen={isGoogleSheetsModalOpen}
            onClose={() => setIsGoogleSheetsModalOpen(false)}
            products={products}
            transactions={transactions}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {/* Footer */}
      <footer className={`border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-3 sm:py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400 ${
        activeTab === 'cashier' ? 'hidden lg:hidden' : ''
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img 
              src="/assets/aistudio/GM_Logo-ai_f89efb6e.png" 
              alt="GreenMart Logo" 
              className="w-5 h-5 object-contain" 
            />
            <span className="font-bold text-slate-900 dark:text-white">GreenMart</span>
            <span>&bull; Sistem Kasir POS &amp; Rekap Statistik Harian Terpadu</span>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <button 
              type="button" 
              onClick={openDeployModal}
              className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
            >
              Cadangkan &amp; Unduh Berkas Sistem (.ZIP)
            </button>
            <span>&bull;</span>
            <button 
              type="button" 
              onClick={openShortcutsModal}
              className="hover:underline"
            >
              Shortcuts (Ctrl+/)
            </button>
          </div>
        </div>
      </footer>

    </div>
  );
}
