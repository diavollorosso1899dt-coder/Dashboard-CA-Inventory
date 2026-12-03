'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  FileCheck2, 
  PlusCircle, 
  Search, 
  Clock, 
  CheckCircle2, 
  Truck, 
  X, 
  Printer, 
  Package, 
  Calendar,
  AlertCircle,
  FileSpreadsheet,
  UploadCloud,
  Layers,
  ArrowRight,
  GitMerge,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Filter,
  CheckSquare,
  BarChart3,
  Boxes,
  HelpCircle,
  RefreshCw,
  Trash2, 
  ExternalLink, 
  ChevronRight,
  ChevronDown,
  MapPin,
  ImageIcon,
  Eye,
  Upload,
  FileEdit,
  Ban,
  Building2,
  ArrowDownNarrowWide,
  FileText
} from 'lucide-react';
import { RequestOrder, Outlet, ROItem, ROStatus } from '@/lib/supabase/types';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { getItemImageUrl, setItemImageOverride } from '@/lib/assetImageHelper';
import { getItemSpecification, setItemSpecificationOverride } from '@/lib/assetSpecHelper';
import UploadImageModal from '@/components/items/UploadImageModal';
import AreaFilterPills from '@/components/ui/AreaFilterPills';
import { normalizeRegion, matchesRegion, StandardRegion } from '@/lib/utils/region-helper';
import EditSpecModal from '@/components/items/EditSpecModal';
import ColumnVisibilityPicker, { ColumnItem } from '@/components/ui/ColumnVisibilityPicker';
import { Toast, ToastMessage } from '@/components/ui/Toast';
import { formatDateSlash } from '@/lib/utils/date-formatter';
import { sortOrdersNewestFirst } from '@/lib/utils/ro-sorter';
import { RoDateField, getRoDateByField, matchesRoDateRange } from '@/lib/distribution/ro-date-filter';
import { buildRoDuplicateKey } from '@/lib/distribution/ro-duplicate';
import { SortableHeader, useTableSort } from '@/components/ui/SortableHeader';
import { getAllSessionsSync, loadSession } from '@/lib/so-harian/storageService';
import { SOItem } from '@/lib/so-harian/inventoryEngine';
import { resolveSoStockQty } from '@/lib/so-harian/rollover';
import { isRoFinalizedForActiveList } from '@/lib/distribution/ro-visibility';
import { mergeSoStockItemLists } from '@/lib/master/additions';
import { readRoStatusSnapshot, shouldAutoSync, RO_AUTO_SYNC_MIN_INTERVAL_MS } from '@/lib/distribution/ro-auto-sync';

/** Jam sync terakhir; tanggal ikut ditampilkan bila bukan hari ini. */
function formatSyncClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const time = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? time
    : `${date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} ${time}`;
}

interface RoManagerViewProps {
  initialOrders?: RequestOrder[];
  outlets?: Outlet[];
}

type StageKey = 
  | 'ALL'
  | 'REQUEST_ORDER'
  | 'INPUT_DATA'
  | 'PILIH_PROSES'
  | 'KELOLA_PR'
  | 'READY_STOCK'
  | 'SURAT_JALAN'
  | 'ASET_SAMPAI'
  | 'CHECKLIST'
  | 'UPDATE_SLA'
  | 'SELESAI'
  | 'DIBATALKAN';

interface StageDefinition {
  key: StageKey;
  stepNum: number;
  label: string;
  sub: string;
  color: string;
  shape: 'pill' | 'rect' | 'diamond';
}

const WORKFLOW_STAGES: StageDefinition[] = [
  { key: 'REQUEST_ORDER', stepNum: 1, label: 'On Proses', sub: 'Order Masuk', color: 'border-blue-400 bg-blue-50 text-blue-900 dark:border-blue-600 dark:bg-blue-950/50 dark:text-blue-200', shape: 'pill' },
  { key: 'INPUT_DATA', stepNum: 2, label: 'Input Sistem', sub: 'Record Sheet', color: 'border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-200', shape: 'rect' },
  { key: 'PILIH_PROSES', stepNum: 3, label: 'Pilih Proses', sub: 'Stok vs PR?', color: 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500 dark:bg-amber-950/50 dark:text-amber-200', shape: 'diamond' },
  { key: 'DIBATALKAN', stepNum: 0, label: 'Dibatalkan', sub: 'RO Ditolak', color: 'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-600 dark:bg-rose-950/50 dark:text-rose-200', shape: 'pill' },
];

const STAGE_BADGE_LABEL: Record<string, string> = {
  REQUEST_ORDER: 'On Proses',
  INPUT_DATA: 'Input Sistem',
  PILIH_PROSES: 'Pilih Proses',
  KELOLA_PR: 'Butuh PR',
  READY_STOCK: 'Ready Stock',
  SURAT_JALAN: 'Surat Jalan',
  ASET_SAMPAI: 'Aset Sampai',
  CHECKLIST: 'Checklist',
  CHECKLIST_DONE: 'Checklist Selesai',
  UPDATE_SLA: 'Update SLA',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

const STAGE_BADGE_CLASS: Record<string, string> = {
  REQUEST_ORDER: 'bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-700',
  INPUT_DATA: 'bg-indigo-50 text-indigo-900 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-700',
  PILIH_PROSES: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700',
  KELOLA_PR: 'bg-orange-50 text-orange-900 border-orange-300 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-700',
  READY_STOCK: 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700',
  SURAT_JALAN: 'bg-cyan-50 text-cyan-900 border-cyan-300 dark:bg-cyan-950/50 dark:text-cyan-200 dark:border-cyan-700',
  ASET_SAMPAI: 'bg-teal-50 text-teal-900 border-teal-300 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-700',
  CHECKLIST: 'bg-purple-50 text-purple-900 border-purple-300 dark:bg-purple-950/50 dark:text-purple-200 dark:border-purple-700',
  CHECKLIST_DONE: 'bg-purple-50 text-purple-900 border-purple-300 dark:bg-purple-950/50 dark:text-purple-200 dark:border-purple-700',
  UPDATE_SLA: 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  SELESAI: 'bg-green-100 text-green-900 border-green-300 dark:bg-green-950/50 dark:text-green-200 dark:border-green-700',
  DIBATALKAN: 'bg-rose-100 text-rose-950 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
};

const ITEM_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  ON_PROSES: {
    label: 'On Proses',
    className: 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  },
  GUDANG_SCGA: {
    label: 'Ready Stock',
    className: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  PR_VENDOR: {
    label: 'Butuh PR',
    className: 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  },
  CANCELLED: {
    label: 'Dibatalkan',
    className: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  },
};

const RO_COLUMNS: ColumnItem[] = [
  { id: 'ro_number', label: 'No. RO / ID', alwaysVisible: true },
  { id: 'order_date', label: 'Tanggal Order' },
  { id: 'request_date', label: 'Tanggal Permintaan' },
  { id: 'branch', label: 'Cabang Outlet' },
  { id: 'items', label: 'Item & Alokasi' },
  { id: 'images', label: 'Gambar' },
  { id: 'stage', label: 'Tahapan Alur' },
  { id: 'actions', label: 'Aksi Alur Kerja', alwaysVisible: true },
];

export function getUniqueRoItems(items: ROItem[]): ROItem[] {
  const seen = new Set<string>();
  return (items || []).filter((it) => {
    const key = it.item_name.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function normalizeRoKey(val?: string | null): string {
  return (val || '').toLowerCase().replace(/^ro[-_\s]*/i, '').replace(/\./g, '').trim();
}

/**
 * Status efektif item di Kelola RO.
 *
 * Nilai `stock_source` di database adalah hasil keputusan user, jadi selalu
 * dipakai apa adanya. Sebelumnya status ini "diturunkan" menjadi On Proses
 * saat RO masih di tahap REQUEST_ORDER, sehingga item yang sudah dialokasikan
 * (misalnya Ready Stock pada RO yang baru sebagian diproses) tampak belum
 * diproses dan bisa tertimpa saat modal disimpan ulang.
 */
export const getItemEffectiveStatus = (it: ROItem, _ro?: RequestOrder): 'ON_PROSES' | 'GUDANG_SCGA' | 'PR_VENDOR' | 'CANCELLED' => {
  if (it.stock_source === 'GUDANG_SCGA' || it.stock_source === 'PR_VENDOR' || it.stock_source === 'CANCELLED') {
    return it.stock_source;
  }
  return 'ON_PROSES';
};

export const isItemPendingInRo = (it: ROItem, ro?: RequestOrder): boolean => {
  return getItemEffectiveStatus(it, ro) === 'ON_PROSES';
};

export const getRoPendingItems = (ro: RequestOrder): ROItem[] => {
  return (ro.items || []).filter(it => isItemPendingInRo(it, ro));
};

/**
 * Item yang masih perlu diproses di modal "Pilih Proses".
 *
 * Item yang sudah dialokasikan ke Ready Stock (GUDANG_SCGA) sudah masuk ke
 * Pemantauan Distribusi, jadi tidak ditampilkan lagi di modal. Item tetap
 * disimpan di RO (riwayat alokasi tidak hilang) dan tetap tampil di tabel
 * Kelola RO dengan badge statusnya.
 */
export const getProcessModalItems = (
  ro: RequestOrder
): Array<{ item: ROItem; index: number }> => {
  return (ro.items || [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => getItemEffectiveStatus(item, ro) !== 'GUDANG_SCGA');
};

/**
 * Helper untuk menentukan apakah dokumen RO sudah selesai/dibatalkan.
 * RO yang itemnya sudah dialokasikan (Ready Stock / PR Vendor) TETAP tampil
 * di Kelola RO supaya riwayat alokasinya tidak hilang.
 */
export const isRoAllocatedOutOfMenu = (ro: RequestOrder): boolean => {
  return isRoFinalizedForActiveList(ro);
};

export function RoManagerView({ initialOrders = [], outlets = [] }: RoManagerViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const urlRegion = searchParams ? searchParams.get('region') : null;
  const initialRegion = normalizeRegion(urlRegion);

  const [orders, setOrders] = useState<RequestOrder[]>(initialOrders);
  const [outletList, setOutletList] = useState<Outlet[]>(outlets);
  const [isLoading, setIsLoading] = useState(initialOrders.length === 0);
  const [search, setSearch] = useState('');
  const [selectedStage, setSelectedStage] = useState<StageKey>('ALL');
  const [showPipelineStepper, setShowPipelineStepper] = useState(false);
  const [smartFilter, setSmartFilter] = useState<'ALL' | 'CLEAN' | 'DUPLICATES'>('ALL');
  const [selectedRegion, setSelectedRegion] = useState<'ALL' | 'JABODETABEK' | 'KALBAR'>(initialRegion);
  const [selectedSource, setSelectedSource] = useState<'ALL' | 'KALBAR_SHEET' | 'JABO_SHEET' | 'MANUAL'>('ALL');
  const [dateField, setDateField] = useState<RoDateField>('order_date');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const autoSyncInFlightRef = useRef(false);
  const lastAutoSyncCheckRef = useRef(0);
  const lastAutoSyncAttemptRef = useRef(0);

  const applyDatePreset = (preset: 'today' | '7days' | 'month' | 'clear') => {
    if (preset === 'clear') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const now = new Date();
    const toYmd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayStr = toYmd(now);
    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7days') {
      const d7 = new Date(now);
      d7.setDate(now.getDate() - 6);
      setStartDate(toYmd(d7));
      setEndDate(todayStr);
    } else if (preset === 'month') {
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toYmd(firstOfMonth));
      setEndDate(todayStr);
    }
  };

  // SO Harian Stock lookup state
  const [soStockItems, setSoStockItems] = useState<SOItem[]>([]);
  const [soSessionDate, setSoSessionDate] = useState<string | null>(null);
  const [isSoStockLoading, setIsSoStockLoading] = useState(true);

  const fetchSoStock = async (targetRegion: 'JABODETABEK' | 'KALBAR') => {
    setIsSoStockLoading(true);
    try {
      // 1. Data lokal perangkat ini untuk region yang sama.
      let localPick: { tanggal: string | null; items: SOItem[] } = { tanggal: null, items: [] };
      try {
        const localSessions = getAllSessionsSync(targetRegion);
        for (const session of localSessions.slice(0, 3)) {
          const { items } = await loadSession(session.id);
          if (items && items.length > 0) {
            localPick = { tanggal: session.tanggal || null, items };
            break;
          }
        }
      } catch (localErr) {
        console.warn('Gagal membaca sesi SO lokal:', localErr);
      }

      // 2. Data dari Supabase lewat server, difilter region.
      let cloudPick: { tanggal: string | null; items: SOItem[] } = { tanggal: null, items: [] };
      try {
        const res = await fetch(`/api/so/stock?region=${targetRegion}`, { cache: 'no-store' });
        const json = await res.json();
        if (json?.success && Array.isArray(json.items) && json.items.length > 0) {
          cloudPick = { tanggal: json.session?.tanggal || null, items: json.items };
        }
      } catch (cloudErr) {
        console.warn('Gagal memuat stok SO dari server:', cloudErr);
      }

      // 3. Pakai sesi dengan tanggal terbaru. Jika tanggalnya sama, gabungkan
      //    keduanya: item lokal menang (hitungan fisik terbaru), item cloud-only
      //    tetap dipertahankan (termasuk item master tambahan dari RO).
      const useCloud =
        cloudPick.items.length > 0 &&
        (!localPick.items.length || (cloudPick.tanggal || '') > (localPick.tanggal || ''));

      let pick = useCloud ? cloudPick : localPick;
      if (
        !useCloud &&
        localPick.items.length > 0 &&
        cloudPick.items.length > 0 &&
        (localPick.tanggal || '') === (cloudPick.tanggal || '')
      ) {
        pick = {
          tanggal: localPick.tanggal,
          items: mergeSoStockItemLists(localPick.items, cloudPick.items),
        };
      }

      setSoSessionDate(pick.tanggal);
      setSoStockItems(pick.items);
    } catch (e) {
      console.warn('Failed to load SO stock:', e);
    } finally {
      setIsSoStockLoading(false);
    }
  };

  const getSoStockForItem = (it: ROItem): {
    stok_sistem: number;
    qty_fisik?: number | null;
    qty: number;
    source: 'FISIK' | 'SISTEM';
    satuan?: string;
    found: boolean;
  } => {
    if (!soStockItems || soStockItems.length === 0) {
      return { stok_sistem: 0, qty: 0, source: 'SISTEM', found: false };
    }
    const cleanName = (it.item_name || '').toLowerCase().trim();
    const cleanSku = (it.sku || '').toLowerCase().trim();

    const toResult = (match: SOItem) => {
      const resolved = resolveSoStockQty(match);
      return {
        stok_sistem: match.stok_sistem ?? 0,
        qty_fisik: match.qty_fisik,
        qty: resolved.qty,
        source: resolved.source,
        satuan: match.satuan || it.unit || 'pcs',
        found: true
      };
    };

    if (cleanSku) {
      const matchSku = soStockItems.find(s => (s.kode_barang || '').toLowerCase().trim() === cleanSku);
      if (matchSku) return toResult(matchSku);
    }

    const matchExact = soStockItems.find(s => (s.nama_barang || '').toLowerCase().trim() === cleanName);
    if (matchExact) return toResult(matchExact);

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normCleanName = norm(cleanName);
    if (normCleanName) {
      const matchNorm = soStockItems.find(s => norm(s.nama_barang || '') === normCleanName);
      if (matchNorm) return toResult(matchNorm);
    }

    const matchPartial = soStockItems.find(s => {
      const sName = (s.nama_barang || '').toLowerCase().trim();
      return sName && (cleanName.includes(sName) || sName.includes(cleanName));
    });
    if (matchPartial) return toResult(matchPartial);

    return { stok_sistem: 0, qty: 0, source: 'SISTEM', found: false };
  };

  // Sync selectedRegion with URL query param whenever it changes
  useEffect(() => {
    const nextRegion = normalizeRegion(searchParams ? searchParams.get('region') : null);
    setSelectedRegion(nextRegion);
  }, [searchParams]);

  // Sync orders with initialOrders prop (selalu urutkan data terbaru di atas)
  useEffect(() => {
    if (initialOrders.length > 0) {
      setOrders(sortOrdersNewestFirst(initialOrders));
    }
  }, [initialOrders]);

  // Function to pull latest active orders from API
  const fetchLatestOrders = async (showFeedback = false) => {
    try {
      if (showFeedback) setIsSyncing(true);
      const roRes = await fetch('/api/distribution/ro?active=true', { cache: 'no-store' });
      const roData = await roRes.json();
      if (roData && Array.isArray(roData.data)) {
        setOrders(sortOrdersNewestFirst(roData.data));
      }
    } catch (err: any) {
      // Use console.warn instead of console.error to prevent Next.js error overlay on network disconnect
      console.warn('Fetch latest RO error:', err.message || err);
    } finally {
      if (showFeedback) setIsSyncing(false);
    }
  };

  /**
   * Cek sync RO terakhir. Bila sudah lewat 1 menit, tarik Sheet sekali agar
   * data yang baru masuk tidak menunggu cron harian.
   */
  const maybeAutoSync = async (force = false) => {
    if (autoSyncInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastAutoSyncCheckRef.current < 30_000) return;
    lastAutoSyncCheckRef.current = now;
    autoSyncInFlightRef.current = true;

    try {
      const statusRes = await fetch('/api/sync/status', { cache: 'no-store' });
      if (!statusRes.ok) {
        // Status tidak tersedia (mis. Supabase/DNS sedang gangguan). Jangan
        // memicu sync yang hampir pasti gagal juga.
        console.warn('Status sync tidak tersedia:', `HTTP ${statusRes.status}`);
        return;
      }
      const status = await statusRes.json();
      const snapshot = readRoStatusSnapshot(status);
      if (snapshot.lastSyncAt) setLastSyncAt(snapshot.lastSyncAt);
      if (!shouldAutoSync(snapshot, new Date(now))) return;
      if (!force && now - lastAutoSyncAttemptRef.current < RO_AUTO_SYNC_MIN_INTERVAL_MS) return;
      lastAutoSyncAttemptRef.current = now;

      setIsAutoSyncing(true);
      const res = await fetch('/api/distribution/ro/sync-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setLastSyncAt(new Date().toISOString());
        await fetchLatestOrders(false);
      } else {
        // Lock atau kegagalan sync tidak perlu mengganggu user; manual sync
        // tetap tersedia dan percobaan berikutnya terjadi saat tab difokuskan.
        console.warn('Auto sync RO tidak berjalan:', json.message || `HTTP ${res.status}`);
      }
    } catch (err: any) {
      console.warn('Auto sync RO error:', err?.message || err);
    } finally {
      autoSyncInFlightRef.current = false;
      setIsAutoSyncing(false);
    }
  };

  // Background refresh + auto-sync saat halaman dibuka/fokus.
  useEffect(() => {
    const handleUpdate = () => {
      fetchLatestOrders(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchLatestOrders(false);
        maybeAutoSync();
      }
    };

    window.addEventListener('ca_ro_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    document.addEventListener('visibilitychange', handleVisibility);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchLatestOrders(false);
      }
    }, 15000);

    // Jangan tunggu poll pertama: tarik data saat halaman dibuka.
    maybeAutoSync(true);

    return () => {
      window.removeEventListener('ca_ro_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, []);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Column Visibility state
  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('ca_ro_columns');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      ro_number: true,
      order_date: true,
      request_date: true,
      branch: true,
      items: true,
      images: true,
      stage: true,
      actions: true,
    };
  });

  const visibleColCount = RO_COLUMNS.filter((c) => visibleColumns[c.id] !== false).length;

  // Modals state
  const [isRoModalOpen, setIsRoModalOpen] = useState(false);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelBranch, setExcelBranch] = useState('');
  const [excelText, setExcelText] = useState('');

  // Workflow Action Modals
  const [selectedRoForProcess, setSelectedRoForProcess] = useState<RequestOrder | null>(null);
  const [selectedRoForPr, setSelectedRoForPr] = useState<RequestOrder | null>(null);
  const [selectedRoForSj, setSelectedRoForSj] = useState<RequestOrder | null>(null);
  const [selectedSjItemIds, setSelectedSjItemIds] = useState<string[]>([]);

  useEffect(() => {
    if (selectedRoForSj) {
      const eligible = (selectedRoForSj.items || []).filter(it => it.stock_source !== 'CANCELLED');
      setSelectedSjItemIds(eligible.map(it => it.id));
    } else {
      setSelectedSjItemIds([]);
    }
  }, [selectedRoForSj]);
  const [selectedRoForArrival, setSelectedRoForArrival] = useState<RequestOrder | null>(null);
  const [selectedRoForChecklist, setSelectedRoForChecklist] = useState<RequestOrder | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [uploadModalTarget, setUploadModalTarget] = useState<{ itemName: string; currentImageUrl?: string | null } | null>(null);
  const [editingSpecItem, setEditingSpecItem] = useState<{ itemName: string; specification: string } | null>(null);
  const [rejectReasonModalOpen, setRejectReasonModalOpen] = useState(false);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Item yang tampil di modal Pilih Proses (Ready Stock sudah dialokasikan,
  // jadi tidak perlu dipilih ulang di modal).
  const processModalItems = selectedRoForProcess ? getProcessModalItems(selectedRoForProcess) : [];
  const processModalHiddenReadyCount = selectedRoForProcess
    ? (selectedRoForProcess.items?.length || 0) - processModalItems.length
    : 0;

  const handleUploadSuccess = (updatedItemName: string, newImageUrl: string) => {
    setItemImageOverride(updatedItemName, newImageUrl);
    setSyncFeedback(`Foto "${updatedItemName}" berhasil diunggah & disimpan ke Supabase!`);
    setOrders((prev) => [...prev]);
  };

  const handleSpecSuccess = (updatedItemName: string, newSpec: string) => {
    setItemSpecificationOverride(updatedItemName, newSpec);
    setSyncFeedback(`Spesifikasi "${updatedItemName}" berhasil disimpan ke Supabase!`);
    setOrders((prev) => [...prev]);
  };

  // New RO form state
  const [branchName, setBranchName] = useState(outletList[0]?.branch_name || outletList[0]?.nama || '');
  const [region, setRegion] = useState<'JABODETABEK' | 'KALBAR'>('JABODETABEK');

  // Stok SO harus mengikuti region RO yang sedang diproses. Saat filter area
  // "Semua", region RO adalah satu-satunya sumber yang benar; memakai region
  // form akan menampilkan stok JABODETABEK untuk RO KALBAR.
  const soStockRegion: 'JABODETABEK' | 'KALBAR' = (() => {
    const fromRo = normalizeRegion(selectedRoForProcess?.region);
    if (fromRo === 'JABODETABEK' || fromRo === 'KALBAR') return fromRo;

    const fromFilter = normalizeRegion(selectedRegion);
    if (fromFilter === 'JABODETABEK' || fromFilter === 'KALBAR') return fromFilter;

    return region;
  })();

  useEffect(() => {
    fetchSoStock(soStockRegion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soStockRegion]);

  const [outletSearch, setOutletSearch] = useState('');
  const [requesterName, setRequesterName] = useState('Staff Logistik CA');
  const [targetDeliveryDate, setTargetDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [stockSource, setStockSource] = useState<'GUDANG_SCGA' | 'PR_VENDOR'>('GUDANG_SCGA');
  const [itemsList, setItemsList] = useState<ROItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Grouped Master Outlets for Buat RO Baru modal
  const jaboOutlets = useMemo(() => {
    return outletList
      .filter((o) => normalizeRegion(o.region) === 'JABODETABEK')
      .filter((o) => {
        if (!outletSearch) return true;
        const q = outletSearch.toLowerCase();
        return (o.branch_name || o.nama || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (a.branch_name || a.nama || '').localeCompare(b.branch_name || b.nama || ''));
  }, [outletList, outletSearch]);

  const kalbarOutlets = useMemo(() => {
    return outletList
      .filter((o) => normalizeRegion(o.region) === 'KALBAR')
      .filter((o) => {
        if (!outletSearch) return true;
        const q = outletSearch.toLowerCase();
        return (o.branch_name || o.nama || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (a.branch_name || a.nama || '').localeCompare(b.branch_name || b.nama || ''));
  }, [outletList, outletSearch]);

  const otherOutlets = useMemo(() => {
    return outletList
      .filter((o) => {
        const reg = normalizeRegion(o.region);
        return reg !== 'JABODETABEK' && reg !== 'KALBAR';
      })
      .filter((o) => {
        if (!outletSearch) return true;
        const q = outletSearch.toLowerCase();
        return (o.branch_name || o.nama || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (a.branch_name || a.nama || '').localeCompare(b.branch_name || b.nama || ''));
  }, [outletList, outletSearch]);

  // Keep branchName and region synced when outletList loads or changes
  useEffect(() => {
    if (outletList.length > 0 && (!branchName || branchName === 'CA - Grand Batam Mall')) {
      const first = outletList[0];
      const name = first.branch_name || first.nama || '';
      setBranchName(name);
      const reg = normalizeRegion(first.region);
      setRegion(reg === 'KALBAR' ? 'KALBAR' : 'JABODETABEK');
    }
  }, [outletList, branchName]);

  // SJ Modal inputs
  const [driverName, setDriverName] = useState('Suryanto');
  const [vehicleNumber, setVehicleNumber] = useState('B 9482 SXZ');
  const [expedition, setExpedition] = useState('Armada Internal SCGA');

  // PR Modal inputs
  const [prVendor, setPrVendor] = useState('');
  const [prPoNo, setPrPoNo] = useState('');
  const [prArrivalTarget, setPrArrivalTarget] = useState('');

  // Checklist inputs
  const [picReceiver, setPicReceiver] = useState('Store Manager Toko');
  const [receivedDate, setReceivedDate] = useState(new Date().toISOString().split('T')[0]);
  const [checklistNotes, setChecklistNotes] = useState('');
  const [checkedItems, setCheckedItems] = useState<Record<string, { qty: number; condition: string; checked: boolean }>>({});

  // Initial load
  useEffect(() => {
    if (orders.length === 0) {
      setIsLoading(true);
      fetch('/api/distribution/ro?active=true')
        .then((res) => res.json())
        .then((data) => {
          if (data.data) setOrders(data.data);
        })
        .catch((err) => console.warn('Initial load RO error:', err.message || err))
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
    if (outletList.length === 0) {
      fetch('/api/outlets')
        .then((res) => res.json())
        .then((data) => {
          if (data.data && data.data.length > 0) {
            setOutletList(data.data);
            if (!branchName || branchName === 'CA - Grand Batam Mall') {
              const first = data.data[0];
              const name = first.branch_name || first.nama || '';
              setBranchName(name);
              const reg = normalizeRegion(first.region);
              setRegion(reg === 'KALBAR' ? 'KALBAR' : 'JABODETABEK');
            }
          }
        })
        .catch(console.error);
    }
  }, []);

  // Helper to determine active stage of an RO
  const getRoStage = (ro: RequestOrder): StageKey => {
    if (ro.status === 'REJECTED' || (ro.status as string) === 'CANCELLED' || ro.current_stage === 'DIBATALKAN') return 'DIBATALKAN';
    const activeItems = (ro.items || []).filter(it => it.stock_source !== 'CANCELLED');
    if (ro.items && ro.items.length > 0 && activeItems.length === 0) return 'DIBATALKAN';
    if (ro.current_stage) return ro.current_stage;
    if (ro.status === 'COMPLETED') return 'SELESAI';
    if (ro.status === 'IN_DELIVERY') return 'SURAT_JALAN';
    if (ro.status === 'CHECKLIST_DONE') return 'UPDATE_SLA';
    if (ro.status === 'READY_STOCK' || (activeItems.length > 0 && activeItems.every(it => it.stock_source === 'GUDANG_SCGA'))) return 'READY_STOCK';
    if (activeItems.some(it => it.stock_source === 'PR_VENDOR')) return 'KELOLA_PR';
    if (ro.status === 'APPROVED') return 'PILIH_PROSES';
    return 'REQUEST_ORDER';
  };

  // Single-pass high performance analysis for deduplication, stages, and regions
  const { deduplicationMap, duplicateOrdersCount, stageCounts, regionStats, sourceStats } = useMemo(() => {
    const map = new Map<string, RequestOrder[]>();
    const counts: Record<StageKey, number> = {
      ALL: 0,
      REQUEST_ORDER: 0,
      INPUT_DATA: 0,
      PILIH_PROSES: 0,
      KELOLA_PR: 0,
      READY_STOCK: 0,
      SURAT_JALAN: 0,
      ASET_SAMPAI: 0,
      CHECKLIST: 0,
      UPDATE_SLA: 0,
      SELESAI: 0,
      DIBATALKAN: 0,
    };
    let jaboOrders = 0, jaboItems = 0;
    let kalbarOrders = 0, kalbarItems = 0;
    let kalbarSheetCount = 0, jaboSheetCount = 0, manualCount = 0;

    for (let i = 0; i < orders.length; i++) {
      const ro = orders[i];
      // Jika RO sudah dialokasikan ke Ready Stock (Surat Jalan/Distribusi) atau PR Vendor, jangan masukkan ke antrean aktif Menu Kelola RO
      if (isRoAllocatedOutOfMenu(ro)) {
        continue;
      }

      const key = buildRoDuplicateKey(ro);
      let list = map.get(key);
      if (!list) {
        list = [];
        map.set(key, list);
      }
      list.push(ro);

      // Only increment stage counts if this order belongs to the currently selected region & date range
      if (
        matchesRegion(ro.region, selectedRegion) &&
        matchesRoDateRange(getRoDateByField(ro, dateField), startDate, endDate)
      ) {
        counts.ALL++;
        const st = getRoStage(ro);
        counts[st] = (counts[st] || 0) + 1;
      }

      const itLen = ro.items?.length || 0;
      if (normalizeRegion(ro.region) === 'JABODETABEK') {
        jaboOrders++;
        jaboItems += itLen;
      } else if (normalizeRegion(ro.region) === 'KALBAR') {
        kalbarOrders++;
        kalbarItems += itLen;
      }

      if (ro.source_type === 'GOOGLE_SHEET') {
        if (normalizeRegion(ro.region) === 'KALBAR') kalbarSheetCount++;
        else jaboSheetCount++;
      } else {
        manualCount++;
      }
    }

    let dupeCount = 0;
    for (const list of map.values()) {
      if (list.length > 1) dupeCount += list.length;
    }

    return {
      deduplicationMap: map,
      duplicateOrdersCount: dupeCount,
      stageCounts: counts,
      regionStats: {
        ALL: { orders: orders.length, items: jaboItems + kalbarItems },
        JABODETABEK: { orders: jaboOrders, items: jaboItems },
        KALBAR: { orders: kalbarOrders, items: kalbarItems },
      },
      sourceStats: {
        ALL: orders.length,
        KALBAR_SHEET: kalbarSheetCount,
        JABO_SHEET: jaboSheetCount,
        MANUAL: manualCount,
      },
    };
  }, [orders, selectedRegion, dateField, startDate, endDate]);

  // Filtered orders dengan fast exit & sorting deterministik data terbaru selalu di urutan paling atas
  const filteredOrders = useMemo(() => {
    const searchLower = search.toLowerCase().trim();
    const result = orders.filter((o) => {
      // 1. Dokumen RO yang sudah dialokasikan ke Ready Stock (Surat Jalan) ataupun PR otomatis hilang dari antrean Menu Kelola RO
      if (isRoAllocatedOutOfMenu(o)) return false;

      if (!matchesRegion(o.region, selectedRegion)) return false;

      if (!matchesRoDateRange(getRoDateByField(o, dateField), startDate, endDate)) return false;

      if (selectedSource === 'KALBAR_SHEET') {
        if (o.source_type !== 'GOOGLE_SHEET' || normalizeRegion(o.region) !== 'KALBAR') return false;
      } else if (selectedSource === 'JABO_SHEET') {
        if (o.source_type !== 'GOOGLE_SHEET' || normalizeRegion(o.region) !== 'JABODETABEK') return false;
      } else if (selectedSource === 'MANUAL') {
        if (o.source_type === 'GOOGLE_SHEET') return false;
      }

      const roStage = getRoStage(o);
      if (selectedStage !== 'ALL' && roStage !== selectedStage) return false;

      const key = buildRoDuplicateKey(o);
      const isDupe = (deduplicationMap.get(key)?.length || 0) > 1;

      if (smartFilter === 'CLEAN' && isDupe) return false;
      if (smartFilter === 'DUPLICATES' && !isDupe) return false;

      if (searchLower) {
        const matchSearch =
          o.ro_number.toLowerCase().includes(searchLower) ||
          o.branch_name.toLowerCase().includes(searchLower) ||
          (o.raw_ro_id && o.raw_ro_id.toLowerCase().includes(searchLower)) ||
          o.requester_name.toLowerCase().includes(searchLower);
        if (!matchSearch) return false;
      }

      return true;
    });

    // Selalu urutkan data terbaru di urutan paling atas
    return sortOrdersNewestFirst(result);
  }, [orders, search, selectedStage, smartFilter, selectedRegion, selectedSource, dateField, startDate, endDate, deduplicationMap]);

  const customRoSortFns = useMemo(
    () => ({
      ro_number: (a: RequestOrder, b: RequestOrder) =>
        (a.ro_number || a.raw_ro_id || '').localeCompare(b.ro_number || b.raw_ro_id || '', 'id', { numeric: true }),
      order_date: (a: RequestOrder, b: RequestOrder) => {
        const da = a.request_date ? Date.parse(a.request_date) : 0;
        const db = b.request_date ? Date.parse(b.request_date) : 0;
        return da - db;
      },
      request_date: (a: RequestOrder, b: RequestOrder) => {
        const da = a.target_delivery_date || a.request_date ? Date.parse(a.target_delivery_date || a.request_date) : 0;
        const db = b.target_delivery_date || b.request_date ? Date.parse(b.target_delivery_date || b.request_date) : 0;
        return da - db;
      },
      branch: (a: RequestOrder, b: RequestOrder) =>
        (a.branch_name || '').localeCompare(b.branch_name || '', 'id', { sensitivity: 'base' }),
      items: (a: RequestOrder, b: RequestOrder) =>
        (a.items?.length || 0) - (b.items?.length || 0),
      stage: (a: RequestOrder, b: RequestOrder) =>
        (a.current_stage || a.status || '').localeCompare(b.current_stage || b.status || '', 'id'),
    }),
    []
  );

  const {
    sortField: roSortField,
    sortDirection: roSortDirection,
    handleSort: handleRoSort,
    sortedItems: sortedFilteredOrders,
  } = useTableSort<RequestOrder>(filteredOrders, null, 'asc', customRoSortFns);

  // Reset page to 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedStage, smartFilter, selectedRegion, selectedSource, dateField, startDate, endDate]);

  const totalPages = pageSize === -1 ? 1 : Math.max(1, Math.ceil(sortedFilteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    if (pageSize === -1) return sortedFilteredOrders;
    const start = (currentPage - 1) * pageSize;
    return sortedFilteredOrders.slice(start, start + pageSize);
  }, [sortedFilteredOrders, currentPage, pageSize]);

  // Handler: Sync Google Sheet with Smart Deduplication & Optional Date Range Filter
  const handleSyncSheet = async () => {
    try {
      setIsSyncing(true);
      const rangeNote =
        startDate || endDate
          ? ` (Rentang ${dateField === 'request_date' ? 'Tgl Permintaan' : 'Tgl Order'}: ${startDate ? formatDateSlash(startDate) : 'Awal'} s/d ${endDate ? formatDateSlash(endDate) : 'Akhir'})`
          : '';
      setSyncFeedback(`Menghubungkan ke Google Spreadsheet & menarik data RO${rangeNote}...`);
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (dateField) params.set('dateField', dateField);
      const queryStr = params.toString();
      const syncUrl = queryStr
        ? `/api/distribution/ro/sync-sheet?${queryStr}`
        : '/api/distribution/ro/sync-sheet';

      const res = await fetch(syncUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          dateField,
        }),
      });
      const json = await res.json();

      if (json.success) {
        setSyncFeedback(json.message);
        setLastSyncAt(new Date().toISOString());
        // Refresh orders
        const getRes = await fetch('/api/distribution/ro?active=true');
        const getData = await getRes.json();
        if (getData.data) setOrders(getData.data);
      } else {
        setSyncFeedback(`Gagal: ${json.message}`);
      }
    } catch (e: any) {
      setSyncFeedback(`Terjadi kesalahan: ${e.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Handler: Clean Duplicate ROs
  const handleCleanDuplicates = async () => {
    if (
      !confirm(
        'Bersihkan entri RO duplikat? Sistem menyisakan 1 dokumen untuk setiap kombinasi RO ID, tanggal Order, tanggal Permintaan, Cabang Outlet, dan item yang sama.'
      )
    )
      return;
    try {
      setIsSyncing(true);
      const res = await fetch('/api/distribution/ro/sync-sheet', { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        setSyncFeedback(json.message);
        setSmartFilter('ALL');
        const getRes = await fetch('/api/distribution/ro?active=true');
        const getData = await getRes.json();
        if (getData.data) setOrders(getData.data);
      } else {
        setToast({ type: 'error', message: json.message || 'Gagal membersihkan duplikat RO' });
      }
    } catch (e: any) {
      setToast({ type: 'error', message: e?.message || 'Gagal sinkronisasi data' });
    } finally {
      setIsSyncing(false);
    }
  };

  // Handler: Save Process Decision (Stok vs PR vs Batal)
  const handleSaveProcessDecision = async () => {
    if (!selectedRoForProcess) return;
    const targetRegion = soStockRegion;
    try {
      setIsSubmitting(true);
      // Item groups based on user decision:
      const readyItems = selectedRoForProcess.items.filter(it => it.stock_source === 'GUDANG_SCGA');
      const prItems = selectedRoForProcess.items.filter(it => it.stock_source === 'PR_VENDOR');
      const cancelledItems = selectedRoForProcess.items.filter(it => it.stock_source === 'CANCELLED');
      const pendingItems = selectedRoForProcess.items.filter(it => !it.stock_source || it.stock_source === 'ON_PROSES');
      const allDone = pendingItems.length === 0;

      let nextStage: StageKey;
      let nextStatus: ROStatus;

      const targetId = selectedRoForProcess.id;
      const targetRoNo = selectedRoForProcess.ro_number;
      const targetRawId = selectedRoForProcess.raw_ro_id;
      const targetKey = normalizeRoKey(targetRawId || targetRoNo);

      // Semua item ditolak/dibatalkan: dokumen tetap disimpan sebagai riwayat
      // (tidak dihapus), lalu keluar dari daftar aktif karena sudah final.
      if (allDone && cancelledItems.length === selectedRoForProcess.items.length) {
        const cancelNotes = (selectedRoForProcess.notes || '').replace(/\[PROCESSED_FROM_RO\]/g, '').trim();

        const cancelRes = await fetch('/api/distribution/ro', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedRoForProcess.id,
            updates: {
              ro_number: selectedRoForProcess.ro_number,
              items: selectedRoForProcess.items,
              current_stage: 'DIBATALKAN',
              status: 'CANCELLED',
              notes: cancelNotes,
            },
          }),
        });

        const cancelJson = await cancelRes.json();
        if (!cancelJson.success) {
          throw new Error(cancelJson.error || 'Gagal menyimpan pembatalan RO ke Supabase');
        }

        setOrders(prev => prev.map(o => {
          const match = (targetId && o.id === targetId) ||
                        (targetRoNo && o.ro_number === targetRoNo) ||
                        (targetRawId && o.raw_ro_id === targetRawId) ||
                        (targetKey && normalizeRoKey(o.raw_ro_id || o.ro_number) === targetKey);
          return match
            ? {
                ...o,
                items: selectedRoForProcess.items,
                current_stage: 'DIBATALKAN',
                status: 'CANCELLED',
                notes: cancelNotes,
              }
            : o;
        }));

        try {
          localStorage.setItem('ca_ro_last_update', Date.now().toString());
          window.dispatchEvent(new Event('ca_ro_updated'));
        } catch {}

        setToast({ type: 'info', message: `Seluruh item dibatalkan. Dokumen ${selectedRoForProcess.ro_number} disimpan sebagai riwayat dan keluar dari daftar aktif.` });
        setSelectedRoForProcess(null);
        return;
      }

      // Sesuai Flowchart: Ready Stock mengalir ke Pemantauan Distribusi (Bukan langsung terbit Surat Jalan di Kelola RO)
      if (allDone) {
        if (prItems.length === 0 && readyItems.length > 0) {
          nextStage = 'READY_STOCK';
          nextStatus = 'READY_STOCK';
        } else if (readyItems.length === 0 && prItems.length > 0) {
          nextStage = 'KELOLA_PR';
          nextStatus = 'NEED_PR';
        } else {
          nextStage = 'READY_STOCK';
          nextStatus = 'READY_STOCK';
        }
      } else {
        nextStage = 'REQUEST_ORDER';
        nextStatus = 'INPUT_SYSTEM';
      }

      const existingNotes = (selectedRoForProcess.notes || '').replace(/\[PROCESSED_FROM_RO\]/g, '').trim();
      const updatedNotes = allDone
        ? (existingNotes ? `${existingNotes} • [PROCESSED_FROM_RO]` : '[PROCESSED_FROM_RO]')
        : existingNotes;

      const roPatchRes = await fetch('/api/distribution/ro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedRoForProcess.id,
          updates: {
            ro_number: selectedRoForProcess.ro_number,
            items: selectedRoForProcess.items,
            current_stage: nextStage,
            status: nextStatus,
            notes: updatedNotes,
          },
        }),
      });

      const roPatchJson = await roPatchRes.json();
      if (!roPatchJson.success) {
        throw new Error(roPatchJson.error || 'Gagal menyimpan perubahan alokasi ke Supabase');
      }

      // Dokumen RO tetap tampil di Kelola RO; item yang sudah dialokasikan
      // hanya berpindah tujuan, bukan hilang dari dokumen asalnya.
      setOrders(prev => prev.map(o => {
        const match = (targetId && o.id === targetId) ||
                      (targetRoNo && o.ro_number === targetRoNo) ||
                      (targetRawId && o.raw_ro_id === targetRawId) ||
                      (targetKey && normalizeRoKey(o.raw_ro_id || o.ro_number) === targetKey);
        return match
          ? {
              ...o,
              items: selectedRoForProcess.items,
              current_stage: nextStage,
              status: nextStatus,
              notes: updatedNotes,
            }
          : o;
      }));

      // Broadcast event real-time ke menu Pemantauan Distribusi & PR
      try {
        localStorage.setItem('ca_ro_last_update', Date.now().toString());
        window.dispatchEvent(new Event('ca_ro_updated'));
      } catch {}

      // Catat item non-cancel yang belum ada di master katalog/master stok SO.
      // Kegagalan di sini tidak boleh membatalkan penyimpanan RO.
      let masterFeedback = '';
      try {
        const candidates = selectedRoForProcess.items
          .filter(
            (it) =>
              String(it.stock_source || '').trim().toUpperCase() !== 'CANCELLED'
          )
          .filter((it) => String(it.item_name || '').trim())
          .map((it) => ({
            item_name: it.item_name,
            sku: it.sku || '',
            unit: it.unit || '',
            item_type: it.item_type || '',
            classification: it.item_type || '',
            stock_source: it.stock_source || '',
          }));

        if (candidates.length > 0) {
          const addRes = await fetch('/api/master/additions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              region: targetRegion,
              ro_number: targetRoNo,
              items: candidates,
            }),
          });
          const addJson = await addRes.json().catch(() => null);

          if (addJson?.migrationRequired) {
            masterFeedback =
              ' Master tambahan belum aktif; jalankan supabase/master-asset-additions.sql.';
          } else if (
            addJson?.success &&
            (Number(addJson.addedToMaster) > 0 ||
              Number(addJson.addedToSession) > 0)
          ) {
            masterFeedback = ` ${Number(addJson.addedToMaster) || 0} item baru masuk master, ${
              Number(addJson.addedToSession) || 0
            } masuk sesi SO.`;
          } else if (!addJson?.success) {
            masterFeedback = ' Master tambahan gagal disinkronkan.';
          }
        }
      } catch (err) {
        console.warn('Gagal menyinkronkan master tambahan:', err);
        masterFeedback = ' Master tambahan gagal disinkronkan.';
      }

      try {
        await fetchSoStock(targetRegion);
      } catch {}

      if (allDone) {
        if (prItems.length === 0 && readyItems.length > 0) {
          setToast({
            type: 'success',
            message: `Semua item (${readyItems.length}) Ready Stock! Diteruskan ke Pemantauan Distribusi untuk pemilihan status kirim.`,
          });
        } else if (readyItems.length === 0 && prItems.length > 0) {
          setToast({
            type: 'info',
            message: `Semua item (${prItems.length}) dialokasikan ke Purchase Procurement (PR) vendor.`,
          });
        } else {
          setToast({
            type: 'success',
            message: `Alokasi selesai: ${readyItems.length} item Ready Stock (ke Pemantauan Distribusi), ${prItems.length} item masuk Pengadaan PR.`,
          });
        }
      } else {
        setToast({
          type: 'success',
          message: `Alokasi item berhasil disimpan! Dokumen tetap ada di Kelola RO; ${readyItems.length + prItems.length} item sudah dialokasikan, tersisa ${pendingItems.length} item On Proses.`,
        });
      }

      if (masterFeedback) {
        setToast((prev) =>
          prev
            ? { ...prev, message: `${prev.message}${masterFeedback}` }
            : prev
        );
      }

      setSelectedRoForProcess(null);
    } catch (e) {
      console.error(e);
      setToast({ type: 'error', message: 'Gagal memproses alokasi RO' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Confirm Reject Whole RO from Process Modal (Sesuai Flowchart: Otomatis Terhapus dari Aplikasi)
  const handleConfirmRejectRo = async () => {
    if (!selectedRoForProcess) return;
    try {
      setIsSubmitting(true);
      const targetId = selectedRoForProcess.id;
      const targetRoNo = selectedRoForProcess.ro_number;
      const targetRawId = selectedRoForProcess.raw_ro_id;
      const targetKey = normalizeRoKey(targetRawId || targetRoNo);

      const params = new URLSearchParams();
      const deleteId = targetId || targetRoNo;
      if (deleteId) params.set('id', deleteId);
      const reason = rejectReasonText.trim();
      if (reason) params.set('reason', reason);

      const res = await fetch(`/api/distribution/ro?${params.toString()}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || json?.message || `Gagal menghapus RO (HTTP ${res.status})`);
      }

      setOrders(prev => prev.filter(o => {
        if (targetId && o.id === targetId) return false;
        if (targetRoNo && o.ro_number === targetRoNo) return false;
        if (targetRawId && o.raw_ro_id === targetRawId) return false;
        const oKey = normalizeRoKey(o.raw_ro_id || o.ro_number);
        if (targetKey && oKey && oKey === targetKey) return false;
        return true;
      }));

      try {
        localStorage.setItem('ca_ro_last_update', Date.now().toString());
        window.dispatchEvent(new Event('ca_ro_updated'));
      } catch {}

      setRejectReasonModalOpen(false);
      setRejectReasonText('');
      setToast({ type: 'info', message: `Dokumen ${selectedRoForProcess.ro_number} berhasil dibatalkan dan otomatis terhapus dari aplikasi.` });
      setSelectedRoForProcess(null);
    } catch (e: any) {
      console.error(e);
      setToast({ type: 'error', message: e?.message || 'Gagal menghapus RO dari aplikasi' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Restore Canceled RO back to Pilih Proses
  const handleReactivateRo = async (ro: RequestOrder) => {
    if (!confirm(`Pulihkan dan buka kembali dokumen RO ${ro.ro_number} ke tahap Pilih Proses?`)) return;
    try {
      setIsSubmitting(true);
      const restoredItems = ro.items.map(it => ({
        ...it,
        stock_source: (it.stock_source === 'CANCELLED' ? 'GUDANG_SCGA' : it.stock_source) as any,
      }));

      await fetch('/api/distribution/ro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ro.id,
          updates: {
            items: restoredItems,
            current_stage: 'PILIH_PROSES',
            status: 'PENDING',
            rejection_reason: null,
            rejected_at: null,
          },
        }),
      });

      setOrders(prev => prev.map(o => o.id === ro.id ? {
        ...o,
        items: restoredItems,
        current_stage: 'PILIH_PROSES',
        status: 'PENDING',
        rejection_reason: null,
        rejected_at: null,
      } : o));
      setToast({ type: 'success', message: `Dokumen ${ro.ro_number} berhasil dipulihkan!` });
    } catch (e) {
      console.error(e);
      setToast({ type: 'error', message: 'Gagal memulihkan RO' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Save PR & Arrival
  const handleSavePrArrival = async (isArrivedConfirm = false) => {
    if (!selectedRoForPr) return;
    try {
      setIsSubmitting(true);
      const updatedItems = selectedRoForPr.items.map(it => {
        if (it.stock_source === 'PR_VENDOR') {
          return {
            ...it,
            pr_vendor_name: prVendor || it.pr_vendor_name,
            pr_po_number: prPoNo || it.pr_po_number,
            pr_arrival_date: prArrivalTarget || it.pr_arrival_date,
            is_arrived_at_warehouse: isArrivedConfirm ? true : it.is_arrived_at_warehouse,
            quantity_fulfilled: isArrivedConfirm ? it.quantity_ordered : it.quantity_fulfilled,
          };
        }
        return it;
      });

      const nextStage: StageKey = isArrivedConfirm ? 'READY_STOCK' : 'KELOLA_PR';
      const nextStatus: ROStatus = isArrivedConfirm ? 'READY_STOCK' : 'NEED_PR';

      await fetch('/api/distribution/ro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedRoForPr.id,
          updates: {
            items: updatedItems,
            pr_vendor_name: prVendor || selectedRoForPr.pr_vendor_name,
            pr_po_number: prPoNo || selectedRoForPr.pr_po_number,
            pr_estimated_arrival: prArrivalTarget || selectedRoForPr.pr_estimated_arrival,
            arrival_datetime: isArrivedConfirm ? new Date().toISOString() : selectedRoForPr.arrival_datetime,
            current_stage: nextStage,
            status: nextStatus,
          },
        }),
      });

      setOrders(prev => prev.map(o => o.id === selectedRoForPr.id ? {
        ...o,
        items: updatedItems,
        pr_vendor_name: prVendor || o.pr_vendor_name,
        pr_po_number: prPoNo || o.pr_po_number,
        pr_estimated_arrival: prArrivalTarget || o.pr_estimated_arrival,
        arrival_datetime: isArrivedConfirm ? new Date().toISOString() : o.arrival_datetime,
        current_stage: nextStage,
        status: nextStatus,
      } : o));

      setSelectedRoForPr(null);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Generate SJ
  const handleGenerateSuratJalan = async () => {
    if (!selectedRoForSj) return;
    try {
      setIsSubmitting(true);
      const itemsToShip = selectedRoForSj.items
        .filter(it => selectedSjItemIds.includes(it.id) && it.stock_source !== 'CANCELLED')
        .map((it) => ({
          id: `sji-${Date.now()}-${Math.random().toString().slice(-4)}`,
          item_name: it.item_name,
          specification: it.specification,
          quantity: it.quantity_ordered,
          unit: it.unit || 'Unit',
          notes: it.notes || (it.stock_source === 'GUDANG_SCGA' ? 'Dari Stok Gudang SCGA' : 'Pengadaan PR Vendor (Aset Tiba)'),
        }));

      if (itemsToShip.length === 0) {
        setToast({ type: 'error', message: 'Pilih minimal 1 aset pada checklist untuk diterbitkan ke Surat Jalan.' });
        return;
      }

      const payload = {
        ro_id: selectedRoForSj.id,
        ro_number: selectedRoForSj.ro_number,
        branch_name: selectedRoForSj.branch_name,
        region: selectedRoForSj.region,
        delivery_date: new Date().toISOString().split('T')[0],
        driver_name: driverName,
        vehicle_number: vehicleNumber,
        expedition: expedition,
        sender_name: 'Staff SCGA Warehouse',
        receiver_name: `PIC ${selectedRoForSj.branch_name}`,
        status: 'SHIPPED',
        items: itemsToShip,
        notes: `Diterbitkan dari ${selectedRoForSj.ro_number} (${itemsToShip.length} item dipilih)`,
      };

      const res = await fetch('/api/distribution/surat-jalan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success && json.data) {
        await fetch('/api/distribution/ro', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedRoForSj.id,
            updates: {
              status: 'IN_DELIVERY',
              current_stage: 'SURAT_JALAN',
            },
          }),
        });

        setOrders(prev => prev.map(o => o.id === selectedRoForSj.id ? {
          ...o,
          status: 'IN_DELIVERY',
          current_stage: 'SURAT_JALAN',
        } : o));

        setSelectedRoForSj(null);
        router.push(`/distribution/surat-jalan/print/${json.data.id}`);
      }
    } catch (err) {
      console.error('Failed to generate Surat Jalan:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Confirm Arrival (Belum vs Ya)
  const handleConfirmArrival = async (isArrived: boolean) => {
    if (!selectedRoForArrival) return;
    try {
      setIsSubmitting(true);
      if (!isArrived) {
        // Loopback branch: masih dalam perjalanan
        await fetch('/api/distribution/ro', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedRoForArrival.id,
            updates: {
              notes: `${selectedRoForArrival.notes || ''} [Loopback Kirim: Aset masih dalam perjalanan armada]`,
            },
          }),
        });
        setToast({ type: 'info', message: 'Status diperbarui: Armada masih dalam perjalanan menuju cabang.' });
        setSelectedRoForArrival(null);
      } else {
        // Ya -> Lanjut Checklist
        await fetch('/api/distribution/ro', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: selectedRoForArrival.id,
            updates: {
              current_stage: 'CHECKLIST',
              arrival_datetime: new Date().toISOString(),
            },
          }),
        });

        setOrders(prev => prev.map(o => o.id === selectedRoForArrival.id ? {
          ...o,
          current_stage: 'CHECKLIST',
          arrival_datetime: new Date().toISOString(),
        } : o));

        const curr = selectedRoForArrival;
        setSelectedRoForArrival(null);
        // Open checklist directly
        openChecklistModal(curr);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openChecklistModal = (ro: RequestOrder) => {
    setSelectedRoForChecklist(ro);
    const initialChecked: Record<string, { qty: number; condition: string; checked: boolean }> = {};
    ro.items.forEach(it => {
      initialChecked[it.id] = {
        qty: it.quantity_ordered,
        condition: 'BAIK',
        checked: true,
      };
    });
    setCheckedItems(initialChecked);
    setPicReceiver(ro.pic_receiver || `Store Manager ${ro.branch_name}`);
  };

  // Handler: Save Checklist & SLA & Complete
  const handleSaveChecklistAndComplete = async () => {
    if (!selectedRoForChecklist) return;
    try {
      setIsSubmitting(true);

      // SLA calculation
      const reqDate = new Date(selectedRoForChecklist.request_date).getTime();
      const recDate = new Date(receivedDate).getTime();
      const leadTimeDays = Math.max(1, Math.round((recDate - reqDate) / (1000 * 60 * 60 * 24)));
      const isSlaOnTime = leadTimeDays <= 14;

      const updatedItems = selectedRoForChecklist.items.map(it => {
        const check = checkedItems[it.id];
        return {
          ...it,
          quantity_fulfilled: check?.qty || it.quantity_ordered,
          condition: check?.condition || 'BAIK',
        };
      });

      await fetch('/api/distribution/ro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedRoForChecklist.id,
          updates: {
            items: updatedItems,
            status: 'COMPLETED',
            current_stage: 'SELESAI',
            received_date: receivedDate,
            pic_receiver: picReceiver,
            checklist_notes: checklistNotes,
            sla_lead_time_days: leadTimeDays,
            sla_status: isSlaOnTime ? 'ON_TIME' : 'DELAYED',
          },
        }),
      });

      setOrders(prev => prev.map(o => o.id === selectedRoForChecklist.id ? {
        ...o,
        items: updatedItems,
        status: 'COMPLETED',
        current_stage: 'SELESAI',
        received_date: receivedDate,
        pic_receiver: picReceiver,
        checklist_notes: checklistNotes,
        sla_lead_time_days: leadTimeDays,
        sla_status: isSlaOnTime ? 'ON_TIME' : 'DELAYED',
      } : o));

      setToast({
        type: 'success',
        message: `Alur Selesai! Aset telah diterima di ${selectedRoForChecklist.branch_name}. Lead time SLA: ${leadTimeDays} hari (${isSlaOnTime ? 'ON-TIME' : 'DELAYED'}).`,
      });
      setSelectedRoForChecklist(null);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Add Item to RO
  const handleAddItemToRo = () => {
    if (!itemName.trim()) return;
    setItemsList((prev) => [
      ...prev,
      {
        id: `roi-${Date.now()}`,
        item_name: itemName.trim(),
        quantity_ordered: itemQty,
        quantity_fulfilled: stockSource === 'GUDANG_SCGA' ? itemQty : 0,
        stock_source: stockSource,
      },
    ]);
    setItemName('');
    setItemQty(1);
  };

  const handleSubmitRo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemsList.length === 0) {
      setToast({ type: 'error', message: 'Tambahkan minimal 1 item untuk RO ini.' });
      return;
    }

    try {
      setIsSubmitting(true);
      const payload: Partial<RequestOrder> = {
        ro_number: `RO-CA-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
        branch_name: branchName,
        region,
        requester_name: requesterName,
        request_date: new Date().toISOString().split('T')[0],
        target_delivery_date: targetDeliveryDate || undefined,
        status: 'INPUT_SYSTEM',
        current_stage: 'REQUEST_ORDER',
        source_type: 'MANUAL',
        items: itemsList,
        notes,
      };

      const res = await fetch('/api/distribution/ro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setOrders((prev) => [json.data, ...prev]);
        setIsRoModalOpen(false);
        setItemsList([]);
        setNotes('');
      }
    } catch (err) {
      console.error('Failed to create RO:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. TOP PIPELINE STEPPER BAR (9 TAHAP SESUAI DIAGRAM) - COLLAPSIBLE */}
      <div className="panel-card p-3.5 md:p-4 border border-[#e0e2ec] dark:border-[#444746] rounded-2xl bg-white dark:bg-[#1a1c1e] shadow-xs transition-all">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0b57d0] dark:text-[#a8c7fa] shrink-0">
              <GitMerge className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-xs md:text-sm text-[#1f1f1f] dark:text-[#e3e3e3]">
                  Alur Operasional RO (Pipeline 9-Tahap)
                </h3>
                {selectedStage !== 'ALL' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#001d35] dark:bg-[#004a77] dark:text-[#c2e7ff]">
                    Tahap: {WORKFLOW_STAGES.find((s) => s.key === selectedStage)?.label || selectedStage}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#747775] dark:text-[#8e918f] hidden md:inline">
                    • Semua Tahap Aktif
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#747775] dark:text-[#8e918f] truncate">
                {showPipelineStepper ? 'Klik kotak tahapan untuk memfilter tabel' : 'Klik tombol di kanan untuk membuka visual diagram alur'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            {selectedStage !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedStage('ALL')}
                className="text-xs font-semibold text-[#0b57d0] dark:text-[#a8c7fa] hover:underline"
              >
                Reset Filter
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPipelineStepper(!showPipelineStepper)}
              className="interactive-tap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#e0e2ec] dark:border-[#444746] bg-[#f8fafd] dark:bg-[#282a2c] text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] hover:bg-[#e9eef6] dark:hover:bg-[#35383a] transition-all shadow-2xs"
            >
              <span>{showPipelineStepper ? 'Sembunyikan Alur' : 'Buka Diagram Alur'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#747775] dark:text-[#8e918f] transition-transform duration-200 ${
                  showPipelineStepper ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Collapsible Stepper Content */}
        {showPipelineStepper && (
          <div className="overflow-x-auto pt-3 mt-3 border-t border-[#e0e2ec] dark:border-[#35383a] custom-scrollbar animate-in fade-in duration-200">
            <div className="min-w-[980px] flex items-center justify-between gap-2 py-1">
              {WORKFLOW_STAGES.map((st, idx) => {
                const isActive = selectedStage === st.key;
                const count = stageCounts[st.key] || 0;
                const isPill = st.shape === 'pill';
                const isDiamond = st.shape === 'diamond';

                return (
                  <React.Fragment key={st.key}>
                    <button
                      type="button"
                      onClick={() => setSelectedStage(isActive ? 'ALL' : st.key)}
                      className={`interactive-tap group relative flex flex-col items-center justify-center p-2 transition-all cursor-pointer text-center shrink-0 border-2 ${st.color} ${
                        isPill ? 'rounded-full px-3 py-1.5' : isDiamond ? 'rounded-lg w-[84px] h-[64px]' : 'rounded-xl w-[92px] h-[64px]'
                      } ${isActive ? 'ring-3 ring-blue-500 shadow-md scale-105' : 'hover:scale-102 hover:shadow-xs'}`}
                    >
                      <div className="flex items-center gap-1 font-bold text-[10px] leading-tight">
                        <span>{st.label}</span>
                      </div>
                      <div className="text-[9px] opacity-75">{st.sub}</div>
                      <span className="mt-0.5 inline-flex items-center justify-center px-1.5 rounded-full text-[9px] font-bold bg-slate-800 dark:bg-white text-white dark:text-slate-900">
                        {count}
                      </span>
                    </button>

                    {idx < WORKFLOW_STAGES.length - 1 && (
                      <div className="flex items-center justify-center text-[#c4c7c5] dark:text-[#444746] shrink-0">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. ACTIONS & SMART DEDUPLICATION TOOLBAR */}
      <div className="panel-card p-4 space-y-3 border border-[#e0e2ec] dark:border-[#444746] rounded-2xl bg-white dark:bg-[#1a1c1e]">
        {syncFeedback && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs text-emerald-900 dark:text-emerald-200 animate-in fade-in duration-200">
            <RefreshCw className="h-4 w-4 text-emerald-600 animate-spin shrink-0" />
            <span className="font-medium">{syncFeedback}</span>
          </div>
        )}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#747775] dark:text-[#8e918f]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor RO, ID, nama item, atau cabang..."
              className="w-full rounded-full border border-[#e0e2ec] dark:border-[#444746] bg-[#f0f4f9] dark:bg-[#1e1f20] pl-9 pr-4 py-2 text-xs text-[#1f1f1f] dark:text-[#e3e3e3] focus:border-[#0b57d0] focus:outline-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter duplikat: hanya kelima komponen yang sama yang dihitung duplikat */}
            <div
              className="inline-flex items-center rounded-full border border-[#e0e2ec] dark:border-[#444746] bg-[#f8fafd] dark:bg-[#282a2c] p-0.5"
              title="Duplikat hanya bila RO ID, tanggal Order, tanggal Permintaan, Cabang Outlet, dan item sama"
            >
              <button
                type="button"
                onClick={() => setSmartFilter('ALL')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  smartFilter === 'ALL'
                    ? 'bg-white dark:bg-[#1a1c1e] text-[#0b57d0] dark:text-[#a8c7fa] shadow-xs'
                    : 'text-[#747775] dark:text-[#8e918f] hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3]'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setSmartFilter('CLEAN')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  smartFilter === 'CLEAN'
                    ? 'bg-white dark:bg-[#1a1c1e] text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-[#747775] dark:text-[#8e918f] hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3]'
                }`}
                title="Sembunyikan RO yang terdeteksi duplikat"
              >
                Unik
              </button>
              <button
                type="button"
                onClick={() => setSmartFilter('DUPLICATES')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                  smartFilter === 'DUPLICATES'
                    ? 'bg-amber-100 text-amber-900 shadow-xs'
                    : 'text-[#747775] dark:text-[#8e918f] hover:text-[#1f1f1f] dark:hover:text-[#e3e3e3]'
                }`}
                title="RO ID, tanggal Order, tanggal Permintaan, Cabang Outlet, dan item sama"
              >
                Duplikat ({duplicateOrdersCount})
              </button>
            </div>

            {duplicateOrdersCount > 0 && (
              <button
                type="button"
                onClick={handleCleanDuplicates}
                disabled={isSyncing || isAutoSyncing}
                className="interactive-tap inline-flex items-center gap-1.5 rounded-full border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors disabled:opacity-50"
                title="Hapus salinan RO yang kelima komponennya sama"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Bersihkan</span>
              </button>
            )}

            <span
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#747775] dark:text-[#8e918f]"
              title={
                lastSyncAt
                  ? `Sync RO terakhir: ${new Date(lastSyncAt).toLocaleString('id-ID')}`
                  : 'Belum ada sync RO'
              }
            >
              {isAutoSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              <span>
                {isAutoSyncing
                  ? 'Memeriksa data terbaru...'
                  : lastSyncAt
                  ? `Sync ${formatSyncClock(lastSyncAt)}`
                  : 'Belum sync'}
              </span>
            </span>

            {/* Sync Official Google Sheet */}
            <button
              onClick={handleSyncSheet}
              disabled={isSyncing || isAutoSyncing}
              title={
                startDate || endDate
                  ? `Tarik data Spreadsheet RO sesuai rentang tanggal (${startDate || 'Awal'} s/d ${endDate || 'Akhir'})`
                  : 'Tarik seluruh data Spreadsheet RO terbaru'
              }
              className="interactive-tap flex items-center gap-1.5 rounded-full border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-3.5 py-2 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>
                {isSyncing
                  ? 'Menyinkronkan...'
                  : startDate || endDate
                  ? 'Tarik Spreadsheet RO (Sesuai Tanggal)'
                  : 'Tarik Spreadsheet RO'}
              </span>
            </button>

            {/* Tarik Data Excel Paste */}
            <button
              onClick={() => setIsExcelModalOpen(true)}
              className="interactive-tap flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#282a2c] text-[#1f1f1f] dark:text-[#e3e3e3] px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>Import CSV/Excel</span>
            </button>

            {/* Column Visibility Picker */}
            <ColumnVisibilityPicker
              columns={RO_COLUMNS}
              visibleColumns={visibleColumns}
              onChange={setVisibleColumns}
              storageKey="ca_ro_columns"
            />

            {/* Buat RO Baru */}
            <button
              onClick={() => {
                if (outletList.length === 0) {
                  fetch('/api/outlets')
                    .then((res) => res.json())
                    .then((data) => {
                      if (data.data) setOutletList(data.data);
                    })
                    .catch(console.error);
                }
                setOutletSearch('');
                setIsRoModalOpen(true);
              }}
              className="interactive-tap flex items-center gap-1.5 rounded-full bg-[#0b57d0] dark:bg-[#a8c7fa] text-white dark:text-[#041e49] px-4 py-2 text-xs font-semibold hover:bg-[#0842a0] transition-colors shadow-sm shrink-0"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Buat RO Baru</span>
            </button>
          </div>
        </div>

        {/* Filter Rentang Tanggal (Tampilan Tabel & Tarik Data Spreadsheet) */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pt-2.5 border-t border-[#e0e2ec] dark:border-[#35383a]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#444746] dark:text-[#c4c7c5]">
              <Calendar className="h-3.5 w-3.5 text-[#0b57d0] dark:text-[#a8c7fa]" />
              <span>Filter Rentang Tanggal:</span>
            </div>

            {/* Selector Acuan Tanggal */}
            <select
              value={dateField}
              onChange={(e) => setDateField(e.target.value as RoDateField)}
              className="rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-[#f8fafd] dark:bg-[#282a2c] px-2.5 py-1.5 text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] focus:border-[#0b57d0] focus:outline-none"
              title="Pilih kolom tanggal yang dijadikan acuan filter & tarik data"
            >
              <option value="order_date">Berdasarkan Tgl Order</option>
              <option value="request_date">Berdasarkan Tgl Permintaan</option>
            </select>

            {/* Dari Tanggal */}
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-[#f0f4f9] dark:bg-[#1e1f20] px-2.5 py-1 text-xs">
              <span className="text-[11px] font-medium text-[#747775] dark:text-[#8e918f]">Dari:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] focus:outline-none"
              />
            </div>

            <span className="text-xs text-[#747775] dark:text-[#8e918f] font-bold">s/d</span>

            {/* Sampai Tanggal */}
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-[#f0f4f9] dark:bg-[#1e1f20] px-2.5 py-1 text-xs">
              <span className="text-[11px] font-medium text-[#747775] dark:text-[#8e918f]">Sampai:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] focus:outline-none"
              />
            </div>

            {/* Quick Presets */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyDatePreset('today')}
                className="rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#282a2c] px-2.5 py-1 text-[11px] font-semibold text-[#444746] dark:text-[#c4c7c5] hover:bg-[#e9eef6] dark:hover:bg-[#35383a] transition-colors"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('7days')}
                className="rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#282a2c] px-2.5 py-1 text-[11px] font-semibold text-[#444746] dark:text-[#c4c7c5] hover:bg-[#e9eef6] dark:hover:bg-[#35383a] transition-colors"
              >
                7 Hari
              </button>
              <button
                type="button"
                onClick={() => applyDatePreset('month')}
                className="rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#282a2c] px-2.5 py-1 text-[11px] font-semibold text-[#444746] dark:text-[#c4c7c5] hover:bg-[#e9eef6] dark:hover:bg-[#35383a] transition-colors"
              >
                Bulan Ini
              </button>
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => applyDatePreset('clear')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 transition-colors"
                >
                  <X className="h-3 w-3" />
                  <span>Reset Tanggal</span>
                </button>
              )}
            </div>
          </div>

          {/* Info Status Rentang Tanggal */}
          <div className="flex items-center gap-2 text-[11px] text-[#747775] dark:text-[#8e918f]">
            {startDate || endDate ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-3 py-1 font-semibold text-[#0b57d0] dark:text-[#a8c7fa]">
                <span>
                  Menampilkan <strong>{filteredOrders.length}</strong> RO ({dateField === 'request_date' ? 'Tgl Permintaan' : 'Tgl Order'}:{' '}
                  {startDate ? formatDateSlash(startDate) : 'Awal'} – {endDate ? formatDateSlash(endDate) : 'Akhir'})
                </span>
              </span>
            ) : (
              <span>Menampilkan semua tanggal ({filteredOrders.length} RO aktif)</span>
            )}
          </div>
        </div>

        {/* Sync Feedback Toast */}
        {syncFeedback && (
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-600 shrink-0" />
              <span>{syncFeedback}</span>
            </div>
            <button onClick={() => setSyncFeedback(null)} className="p-1 hover:bg-blue-100 rounded">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 3. RO DATA TABLE */}
      <div className="panel-card overflow-hidden border border-[#e0e2ec] dark:border-[#444746] rounded-2xl bg-white dark:bg-[#1a1c1e]">
        <div className="overflow-x-auto max-h-[calc(100vh-220px)] overflow-y-auto relative scrollbar-thin">
          <table className="w-full text-left text-xs text-[#1f1f1f] dark:text-[#e3e3e3]">
            <thead className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] text-[11px] font-bold uppercase tracking-wider text-[#444746] dark:text-[#c4c7c5] shadow-xs">
              <tr>
                {visibleColumns.ro_number !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="No. RO / ID"
                      field="ro_number"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.order_date !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="Tanggal Order"
                      field="order_date"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.request_date !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="Tanggal Permintaan"
                      field="request_date"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.branch !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="Cabang Outlet"
                      field="branch"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.items !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="Item & Alokasi"
                      field="items"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.images !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 text-center shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    Gambar
                  </th>
                )}
                {visibleColumns.stage !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    <SortableHeader
                      label="Tahapan Alur Operasional"
                      field="stage"
                      currentSortField={roSortField}
                      currentSortDirection={roSortDirection}
                      onSort={handleRoSort}
                    />
                  </th>
                )}
                {visibleColumns.actions !== false && (
                  <th className="sticky top-0 z-20 bg-[#f0f4f9] dark:bg-[#202225] py-3.5 px-4 text-right shadow-[inset_0_-1px_0_0_#e0e2ec] dark:shadow-[inset_0_-1px_0_0_#444746]">
                    Aksi Alur Kerja
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e2ec] dark:divide-[#444746]/60">
              {isLoading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    {visibleColumns.ro_number !== false && <td className="py-4 px-4"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/60 rounded"></div></td>}
                    {visibleColumns.order_date !== false && <td className="py-4 px-4"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/60 rounded"></div></td>}
                    {visibleColumns.request_date !== false && <td className="py-4 px-4"><div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/60 rounded"></div></td>}
                    {visibleColumns.branch !== false && <td className="py-4 px-4"><div className="h-4 w-36 bg-slate-200 dark:bg-slate-700/60 rounded"></div></td>}
                    {visibleColumns.items !== false && <td className="py-4 px-4"><div className="h-4 w-44 bg-slate-200 dark:bg-slate-700/60 rounded"></div></td>}
                    {visibleColumns.images !== false && <td className="py-4 px-4 text-center"><div className="h-10 w-10 bg-slate-200 dark:bg-slate-700/60 rounded-lg mx-auto"></div></td>}
                    {visibleColumns.stage !== false && <td className="py-4 px-4"><div className="h-6 w-28 bg-slate-200 dark:bg-slate-700/60 rounded-full"></div></td>}
                    {visibleColumns.actions !== false && <td className="py-4 px-4 text-right"><div className="h-7 w-24 bg-slate-200 dark:bg-slate-700/60 rounded-full ml-auto"></div></td>}
                  </tr>
                ))
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount} className="py-12 text-center text-[#747775] dark:text-[#8e918f]">
                    Tidak ada dokumen Request Order (RO) yang cocok dengan filter aktif.
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((o) => {
                  const isCancelled = o.status === 'REJECTED' || (o.status as string) === 'CANCELLED' || o.current_stage === 'DIBATALKAN';
                  const uniqueItems = getUniqueRoItems(o.items || []);
                  const roStage = getRoStage(o);
                  const stageLabel = STAGE_BADGE_LABEL[roStage] || STAGE_BADGE_LABEL.REQUEST_ORDER;
                  const stageClass = STAGE_BADGE_CLASS[roStage] || STAGE_BADGE_CLASS.REQUEST_ORDER;

                  const key = buildRoDuplicateKey(o);
                  const isDupe = (deduplicationMap.get(key)?.length || 0) > 1;

                  return (
                    <tr key={o.id} className="hover:bg-[#f0f4f9]/50 dark:hover:bg-[#282a2c]/50 transition-colors">
                      {/* RO ID */}
                      {visibleColumns.ro_number !== false && (
                        <td className="py-3.5 px-4 font-mono font-bold text-[#0b57d0] dark:text-[#a8c7fa]">
                          <div>{o.ro_number ? (o.ro_number.startsWith('RO-') ? o.ro_number : `RO-${o.ro_number}`).replace(/\.(?=\d{3})/g, '') : (o.raw_ro_id ? `RO-${o.raw_ro_id.replace(/\./g, '')}` : '-')}</div>
                          {o.source_type === 'GOOGLE_SHEET' && (
                            <span className="inline-block mt-0.5 text-[9px] px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Sheet Resmi
                            </span>
                          )}
                          {isDupe && (
                            <span
                              title="RO ID, tanggal Order, tanggal Permintaan, Cabang Outlet, dan item sama"
                              className="inline-block mt-0.5 ml-1 text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-bold"
                            >
                              Duplikat
                            </span>
                          )}
                        </td>
                      )}

                      {/* Tanggal Order */}
                      {visibleColumns.order_date !== false && (
                        <td className="py-3.5 px-4 text-[#444746] dark:text-[#c4c7c5] whitespace-nowrap">
                          <div className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">{formatDateSlash(o.request_date)}</div>
                        </td>
                      )}

                      {/* Tanggal Permintaan (Data dari Sheet) */}
                      {visibleColumns.request_date !== false && (
                        <td className="py-3.5 px-4 text-[#444746] dark:text-[#c4c7c5] whitespace-nowrap">
                          <div className="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">{formatDateSlash(o.target_delivery_date || o.request_date)}</div>
                        </td>
                      )}

                      {/* Branch & Region */}
                      {visibleColumns.branch !== false && (
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">{o.branch_name}</div>
                          <div className="text-[10px] text-[#747775]">{o.region} &bull; {o.requester_name}</div>
                        </td>
                      )}

                      {/* Items: semua item tetap tampil beserta status alokasinya */}
                      {visibleColumns.items !== false && (
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="space-y-1">
                            {uniqueItems.slice(0, 3).map((it, idx) => {
                              const itemStatus = getItemEffectiveStatus(it, o);
                              const badge = ITEM_STATUS_BADGE[itemStatus] ?? ITEM_STATUS_BADGE.ON_PROSES;
                              return (
                              <div key={idx} className="space-y-0.5">
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <Package className="h-3 w-3 text-[#0b57d0] dark:text-[#a8c7fa] shrink-0" />
                                  <span className={`font-medium truncate ${itemStatus === 'CANCELLED' ? 'line-through text-slate-400 dark:text-slate-500' : ''}`}>
                                    {it.item_name}
                                  </span>
                                  <span className="text-[#747775] shrink-0">
                                    (x{it.quantity_ordered} {it.unit || 'unit'})
                                  </span>
                                  <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold border ${badge.className}`}>
                                    {badge.label}
                                  </span>
                                </div>
                                {it.notes && (
                                  <div className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/80 px-1.5 py-0.5 rounded-md flex items-center gap-1.5 mt-0.5 shadow-2xs">
                                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                                    </span>
                                    <FileText className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <span className="truncate italic"><strong className="font-semibold not-italic">Catatan:</strong> {it.notes}</span>
                                  </div>
                                )}
                              </div>
                              );
                            })}
                            {o.notes && o.notes.replace(/\[PROCESSED_FROM_RO\]/g, '').trim() && (
                              <div className="text-[10px] text-blue-700 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40 px-2 py-0.5 rounded border border-blue-200/60 dark:border-blue-800/60 flex items-center gap-1 mt-1">
                                <FileText className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">RO: {o.notes.replace(/\[PROCESSED_FROM_RO\]/g, '').trim()}</span>
                              </div>
                            )}
                            {uniqueItems.length > 3 && (
                              <span className="text-[10px] font-semibold text-[#0b57d0]">
                                +{uniqueItems.length - 3} item lainnya
                              </span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Kolom Gambar (Sesuai Master Aset) */}
                      {visibleColumns.images !== false && (
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap max-w-[130px]">
                            {uniqueItems.slice(0, 3).map((it, idx) => {
                              const imgUrl = getItemImageUrl(it.item_name);
                              return (
                                <div key={idx} className="relative group">
                                  {imgUrl ? (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewImage({ url: imgUrl, title: it.item_name })}
                                      className="relative block w-10 h-10 rounded-lg border border-[#e0e2ec] dark:border-[#444746] overflow-hidden hover:ring-2 hover:ring-[#0b57d0] hover:scale-110 transition-all shadow-2xs bg-white dark:bg-[#282a2c] shrink-0"
                                      title={`Klik perbesar: ${it.item_name}`}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={imgUrl}
                                        alt={it.item_name}
                                        className="w-full h-full object-cover"
                                        loading="lazy"
                                      />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setUploadModalTarget({ itemName: it.item_name, currentImageUrl: null })}
                                      className="w-10 h-10 rounded-lg border border-dashed border-amber-300 dark:border-amber-700/80 bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 flex flex-col items-center justify-center text-amber-700 dark:text-amber-400 text-[8px] shrink-0 transition group/upload"
                                      title={`Klik untuk upload foto ke Supabase (maks 100 KB): ${it.item_name}`}
                                    >
                                      <Upload className="h-3.5 w-3.5 mb-0.5 group-hover/upload:scale-110 transition-transform" />
                                      <span className="font-semibold text-[8px]">Upload</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            {uniqueItems.length > 3 && (
                              <span className="text-[10px] text-[#747775] font-semibold">
                                +{uniqueItems.length - 3}
                              </span>
                            )}
                          </div>
                        </td>
                      )}

                      {/* Stage Progress Badge - status efektif RO di Kelola RO */}
                      {visibleColumns.stage !== false && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${stageClass}`}>
                            {roStage === 'DIBATALKAN' ? <Ban className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" /> : <GitMerge className="h-3.5 w-3.5" />}
                            <span>{stageLabel}</span>
                          </span>
                          {isCancelled && o.rejection_reason && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 max-w-[200px] truncate" title={o.rejection_reason}>
                              Alasan: {o.rejection_reason}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Contextual Action Buttons - Selalu Pilih Proses untuk antrean On Proses */}
                      {visibleColumns.actions !== false && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {isCancelled ? (
                              <button
                                onClick={() => handleReactivateRo(o)}
                                className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-3 py-1 text-[11px] font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 shadow-xs flex items-center gap-1"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Pulihkan RO</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  const itemsForModal = (o.items || []).map(it => ({
                                    ...it,
                                    stock_source: getItemEffectiveStatus(it, o),
                                  }));
                                  setSelectedRoForProcess({ ...o, items: itemsForModal });
                                }}
                                className="rounded-full bg-[#0b57d0] text-white px-3 py-1 text-[11px] font-semibold hover:bg-[#0842a0] shadow-xs flex items-center gap-1"
                              >
                                <GitMerge className="h-3 w-3" />
                                <span>Pilih Proses</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION BAR */}
        {filteredOrders.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border-t border-[#e0e2ec] dark:border-[#444746] bg-[#f8fafd] dark:bg-[#1a1c1e] text-xs">
            <div className="text-[#444746] dark:text-[#c4c7c5]">
              Menampilkan{' '}
              <strong className="text-[#1f1f1f] dark:text-white">
                {pageSize === -1 ? 1 : (currentPage - 1) * pageSize + 1}
              </strong>{' '}
              -{' '}
              <strong className="text-[#1f1f1f] dark:text-white">
                {pageSize === -1 ? filteredOrders.length : Math.min(currentPage * pageSize, filteredOrders.length)}
              </strong>{' '}
              dari <strong className="text-[#0b57d0] dark:text-[#a8c7fa]">{filteredOrders.length} Dokumen RO</strong>{' '}
              <span className="text-[#747775]">
                (Total {filteredOrders.reduce((sum, o) => sum + (o.items?.length || 0), 0)} Baris Item)
              </span>
            </div>

            <div className="flex items-center gap-3 self-end sm:self-auto flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[#747775]">Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="rounded-lg border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#202225] px-2 py-1 text-xs text-[#1f1f1f] dark:text-[#e3e3e3] focus:outline-none"
                >
                  <option value={25}>25 per hal</option>
                  <option value={50}>50 per hal</option>
                  <option value={100}>100 per hal</option>
                  <option value={250}>250 per hal</option>
                  <option value={-1}>Semua Data</option>
                </select>
              </div>

              {pageSize !== -1 && totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-2.5 py-1 rounded-md border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#202225] font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition-colors"
                  >
                    Sebelumnya
                  </button>
                  <span className="px-2 py-1 text-[11px] font-bold text-[#0b57d0] dark:text-[#a8c7fa]">
                    Hal {currentPage} dari {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-2.5 py-1 rounded-md border border-[#e0e2ec] dark:border-[#444746] bg-white dark:bg-[#202225] font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition-colors"
                  >
                    Selanjutnya
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: PILIH PROSES (STOK SCGA VS PR VENDOR) */}
      {/* ========================================================= */}
      {selectedRoForProcess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 border border-[#e0e2ec] dark:border-[#444746] rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e0e2ec] dark:border-[#35383a] pb-3">
              <div className="flex items-center gap-2">
                <GitMerge className="h-5 w-5 text-[#0b57d0]" />
                <div>
                  <h3 className="font-bold text-base text-[#1f1f1f] dark:text-[#e3e3e3]">
                    Tahap 3: Pilih Proses Alokasi
                  </h3>
                  <p className="text-[11px] text-[#747775]">
                    Tentukan ketersediaan stok fisik di Gudang SCGA vs butuh Pengadaan PR baru
                  </p>
                </div>
              </div>
              <button onClick={() => setSelectedRoForProcess(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#e0e2ec] dark:border-[#35383a] space-y-1">
                <div className="flex justify-between items-center">
                  <div><strong>No. RO:</strong> {selectedRoForProcess.ro_number}</div>
                  <div className="text-[11px] text-[#747775]"><strong>Target Permintaan:</strong> {formatDateSlash(selectedRoForProcess.target_delivery_date || selectedRoForProcess.request_date)}</div>
                </div>
                <div><strong>Cabang:</strong> {selectedRoForProcess.branch_name} ({selectedRoForProcess.region})</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-bold text-xs text-slate-700 dark:text-slate-300">
                    Daftar Permintaan Aset ({processModalItems.length} Item)
                  </span>
                  <span className="text-[11px] flex items-center gap-1 text-slate-500">
                    <Boxes className="w-3 h-3 text-indigo-500" />
                    <span>
                      {isSoStockLoading
                        ? 'Memuat stok SO Harian...'
                        : soSessionDate
                          ? `Sinkron Stok SO Harian (${soSessionDate}) — qty fisik bila sudah dihitung, stok sistem bila belum`
                          : 'Stok SO Harian belum tersedia'}
                    </span>
                  </span>
                </div>

                {processModalHiddenReadyCount > 0 && (
                  <p className="flex items-start gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="mt-0.5 w-3 h-3 shrink-0" />
                    <span>
                      {processModalHiddenReadyCount} item sudah <strong>Ready Stock (Gudang SCGA)</strong> dan
                      tidak ditampilkan lagi di modal ini. Item tetap tersimpan di RO dan tampil di tabel
                      Kelola RO.
                    </span>
                  </p>
                )}

                {processModalItems.length === 0 && (
                  <div className="rounded-xl border border-dashed border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 text-center text-[11px] text-emerald-700 dark:text-emerald-300">
                    Semua item RO ini sudah Ready Stock. Tidak ada item yang perlu diproses di modal.
                  </div>
                )}

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {processModalItems.map(({ item: it, index: idx }) => {
                    const imgUrl = getItemImageUrl(it.item_name);
                    return (
                      <div key={it.id || idx} className="p-3 rounded-xl border border-[#e0e2ec] dark:border-[#35383a] bg-white dark:bg-[#282a2c] space-y-2.5 shadow-2xs">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-2.5 pr-2">
                            {imgUrl ? (
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: imgUrl, title: it.item_name })}
                                className="shrink-0 w-10 h-10 rounded-lg border border-[#e0e2ec] dark:border-[#444746] overflow-hidden hover:scale-105 transition-transform"
                                title="Klik untuk memperbesar foto"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={imgUrl} alt={it.item_name} className="w-full h-full object-cover" />
                              </button>
                            ) : (
                              <div className="shrink-0 w-10 h-10 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-center text-slate-400">
                                <ImageIcon className="h-4 w-4 opacity-40" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className={`font-semibold text-xs text-[#1f1f1f] dark:text-[#e3e3e3] truncate ${it.stock_source === 'CANCELLED' ? 'line-through text-slate-400 dark:text-slate-500' : ''}`}>
                                {it.item_name}
                              </div>
                              <div className="flex items-center gap-2 flex-wrap mt-1">
                                <span className="text-[11px] text-[#747775]">
                                  Permintaan: <strong className="text-slate-800 dark:text-slate-200">{it.quantity_ordered} {it.unit || 'unit'}</strong>
                                </span>
                                {(() => {
                                  const soStock = getSoStockForItem(it);
                                  if (!soStock.found) {
                                    return (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700" title="Item ini belum terdata pada sesi Stock Opname Harian. Simpan sesi SO Harian agar stok sistem bisa dibaca.">
                                        <Boxes className="w-3 h-3 text-slate-400" />
                                        <span>Stok SO: Belum terdata</span>
                                      </span>
                                    );
                                  }

                                  const isEnough = soStock.qty >= it.quantity_ordered;
                                  const isZeroOrNegative = soStock.qty <= 0;
                                  const sourceLabel = soStock.source === 'FISIK' ? 'Fisik SO' : 'Sistem SO';
                                  const sourceNote =
                                    soStock.source === 'FISIK'
                                      ? 'qty fisik hasil hitung SO Harian'
                                      : 'stok sistem SO Harian (stok awal + penerimaan - RO)';

                                  if (isZeroOrNegative) {
                                    return (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800" title={`${sourceLabel}: ${soStock.qty} ${soStock.satuan} — ${sourceNote}. Gudang kosong atau habis.`}>
                                        <AlertCircle className="w-3 h-3 text-rose-500" />
                                        <span>Stok SO ({sourceLabel}): {soStock.qty} {soStock.satuan} (Kosong / Butuh PR)</span>
                                      </span>
                                    );
                                  }

                                  if (isEnough) {
                                    return (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800" title={`Tersedia di gudang! ${sourceLabel}: ${soStock.qty} ${soStock.satuan} — ${sourceNote}.`}>
                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                        <span>Stok SO ({sourceLabel}): {soStock.qty} {soStock.satuan} (Tersedia / Cukup)</span>
                                      </span>
                                    );
                                  }

                                  return (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800" title={`${sourceLabel}: ${soStock.qty} ${soStock.satuan} — ${sourceNote}. Kurang ${it.quantity_ordered - soStock.qty} ${soStock.satuan}.`}>
                                      <Clock className="w-3 h-3 text-amber-500" />
                                      <span>Stok SO ({sourceLabel}): {soStock.qty} {soStock.satuan} (Kurang {it.quantity_ordered - soStock.qty})</span>
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                          <select
                            value={it.stock_source || 'ON_PROSES'}
                            onChange={(e) => {
                              const val = e.target.value as any;
                              const updated = [...selectedRoForProcess.items];
                              updated[idx] = { ...updated[idx], stock_source: val };
                              setSelectedRoForProcess({ ...selectedRoForProcess, items: updated });
                            }}
                            className={`w-full shrink-0 rounded-lg border px-2 py-1 text-xs font-semibold outline-hidden transition-colors sm:w-auto ${
                              it.stock_source === 'CANCELLED'
                                ? 'bg-rose-50 border-rose-300 text-rose-800 dark:bg-rose-950/50 dark:border-rose-700 dark:text-rose-200'
                                : it.stock_source === 'PR_VENDOR'
                                ? 'bg-orange-50 border-orange-300 text-orange-800 dark:bg-orange-950/50 dark:border-orange-700 dark:text-orange-200'
                                : it.stock_source === 'GUDANG_SCGA'
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-200'
                                : 'bg-blue-50 border-blue-300 text-blue-800 dark:bg-blue-950/50 dark:border-blue-700 dark:text-blue-200'
                            }`}
                          >
                            <option value="ON_PROSES">On Proses (Belum Ditentukan)</option>
                            <option value="GUDANG_SCGA">Ready Stock (Gudang SCGA)</option>
                            <option value="PR_VENDOR">Belum Tersedia (Butuh PR)</option>
                            <option value="CANCELLED">Cancel / Tolak Item</option>
                          </select>
                        </div>

                        {/* Kolom Catatan Tiap Item */}
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#35383a]">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0 flex items-center gap-1">
                            <FileText className="w-3 h-3 text-slate-400" />
                            <span>Catatan:</span>
                          </span>
                          <input
                            type="text"
                            placeholder="Tambah catatan/keterangan item ini (opsional)..."
                            value={it.notes || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const updated = [...selectedRoForProcess.items];
                              updated[idx] = { ...updated[idx], notes: val };
                              setSelectedRoForProcess({ ...selectedRoForProcess, items: updated });
                            }}
                            className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1a1c1e] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>


              </div>
            </div>

          <div className="flex flex-col gap-2 pt-3 border-t sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => {
                  setRejectReasonText('');
                  setRejectReasonModalOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/40 sm:justify-start sm:py-1.5"
              >
                <Ban className="h-3.5 w-3.5 text-rose-600" />
                <span>Tolak / Batalkan RO</span>
              </button>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => setSelectedRoForProcess(null)}
                  className="w-full rounded-full border px-4 py-2 text-xs font-semibold sm:w-auto"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveProcessDecision}
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0b57d0] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0842a0] disabled:opacity-50 sm:w-auto"
                >
                  {isSubmitting ? 'Memproses Alur...' : 'Simpan & Lanjutkan Alur Otomatis'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL KONFIRMASI TOLAK / BATALKAN RO */}
      {/* ========================================================= */}
      {rejectReasonModalOpen && selectedRoForProcess && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-md p-5 space-y-4 border border-rose-200 dark:border-rose-900 rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800">
                <Ban className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1f1f1f] dark:text-[#e3e3e3]">Tolak &amp; Batalkan RO</h3>
                <p className="text-xs text-[#747775]">{selectedRoForProcess.ro_number} &bull; {selectedRoForProcess.branch_name}</p>
              </div>
            </div>

            <p className="text-xs text-[#444746] dark:text-[#c4c7c5] leading-relaxed">
              Sesuai flowchart alur kerja operasional, dokumen RO ini akan ditolak/dibatalkan dan <strong className="text-rose-600 dark:text-rose-400">otomatis terhapus dari aplikasi</strong> secara permanen.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3]">
                Alasan Penolakan / Pembatalan:
              </label>
              <textarea
                value={rejectReasonText}
                onChange={(e) => setRejectReasonText(e.target.value)}
                placeholder="Contoh: Stok tidak dapat dipenuhi / dibatalkan oleh pihak outlet..."
                rows={3}
                className="w-full text-xs p-2.5 rounded-xl border border-[#e0e2ec] dark:border-[#444746] bg-slate-50 dark:bg-[#282a2c] focus:outline-hidden focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e0e2ec] dark:border-[#35383a]">
              <button
                type="button"
                onClick={() => setRejectReasonModalOpen(false)}
                className="rounded-full border px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectRo}
                disabled={isSubmitting}
                className="rounded-full bg-rose-600 text-white px-5 py-2 text-xs font-semibold hover:bg-rose-700 shadow-xs flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Menghapus...' : 'Ya, Tolak & Hapus dari Aplikasi'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: KELOLA PR & INPUT TGL KEDATANGAN */}
      {/* ========================================================= */}
      {selectedRoForPr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-lg p-6 space-y-4 border border-[#e0e2ec] dark:border-[#444746] rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-orange-600" />
                <div>
                  <h3 className="font-bold text-base text-[#1f1f1f] dark:text-[#e3e3e3]">
                    Tahap 4: Kelola PR &amp; Input Tgl Kedatangan
                  </h3>
                  <p className="text-[11px] text-[#747775]">
                    Pantau pengadaan vendor baru dan konfirmasi saat aset fisik telah tiba di gudang
                  </p>
                </div>
              </div>
              <button onClick={() => setSelectedRoForPr(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 space-y-1">
                <div><strong>No. RO:</strong> {selectedRoForPr.ro_number} &bull; {selectedRoForPr.branch_name}</div>
                <div><strong>Item Butuh PR:</strong> {selectedRoForPr.items.filter(it => it.stock_source === 'PR_VENDOR').length} barang</div>
              </div>

              <div>
                <label className="block font-bold mb-1">Nama Vendor / Supplier</label>
                <input
                  type="text"
                  value={prVendor}
                  onChange={(e) => setPrVendor(e.target.value)}
                  placeholder="Contoh: PT Dapur Stainless Utama"
                  className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Nomor PO Pembelian</label>
                  <input
                    type="text"
                    value={prPoNo}
                    onChange={(e) => setPrPoNo(e.target.value)}
                    placeholder="PO-2026-088"
                    className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Target Tgl Kedatangan Aset</label>
                  <input
                    type="date"
                    value={prArrivalTarget}
                    onChange={(e) => setPrArrivalTarget(e.target.value)}
                    className="w-full rounded-xl border p-2.5 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <button
                type="button"
                onClick={() => handleSavePrArrival(false)}
                disabled={isSubmitting}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
              >
                Simpan Data PR Saja
              </button>

              <button
                type="button"
                onClick={() => handleSavePrArrival(true)}
                disabled={isSubmitting}
                className="flex items-center gap-1.5 rounded-full bg-emerald-700 text-white px-5 py-2 text-xs font-semibold hover:bg-emerald-800 shadow-sm"
              >
                <Boxes className="h-4 w-4" />
                <span>Aset Tiba di Gudang &rarr; Masuk Ready Stock</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: TERBITKAN SURAT JALAN (SJ) */}
      {/* ========================================================= */}
      {selectedRoForSj && (() => {
        const eligibleItems = (selectedRoForSj.items || []).filter(it => it.stock_source !== 'CANCELLED');
        const allSelected = eligibleItems.length > 0 && eligibleItems.every(it => selectedSjItemIds.includes(it.id));

        const toggleSelectAll = () => {
          if (allSelected) {
            setSelectedSjItemIds([]);
          } else {
            setSelectedSjItemIds(eligibleItems.map(it => it.id));
          }
        };

        const toggleItem = (id: string) => {
          setSelectedSjItemIds(prev => 
            prev.includes(id) ? prev.filter(itemId => itemId !== id) : [...prev, id]
          );
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
            <div className="spring-pop panel-card w-full max-w-xl max-h-[90vh] flex flex-col p-6 space-y-4 border rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between border-b pb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Truck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">Tahap 6: Terbitkan Surat Jalan (SJ)</h3>
                    <p className="text-[11px] text-slate-500">Pilih aset yang akan dimuat ke armada dan diterbitkan dokumen SJ</p>
                  </div>
                </div>
                <button onClick={() => setSelectedRoForSj(null)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Content Body */}
              <div className="text-xs space-y-4 overflow-y-auto pr-1 flex-1">
                {/* Info Card */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">No. Dokumen RO</span>
                    <strong className="text-slate-900 dark:text-white font-mono text-xs">{selectedRoForSj.ro_number}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Cabang Tujuan</span>
                    <strong className="text-slate-900 dark:text-white text-xs truncate block">{selectedRoForSj.branch_name}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Status Pilihan</span>
                    <span className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400">
                      <CheckSquare className="w-3.5 h-3.5" />
                      {selectedSjItemIds.length} dari {eligibleItems.length} item
                    </span>
                  </div>
                </div>

                {/* CHECKLIST ASET SECTION */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                      <Boxes className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Checklist Aset yang Dimuat ke Surat Jalan</span>
                    </label>
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {allSelected ? 'Hapus Semua Pilihan' : 'Pilih Semua Aset'}
                    </button>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
                    {selectedRoForSj.items && selectedRoForSj.items.length > 0 ? (
                      selectedRoForSj.items.map((it) => {
                        const isCancelled = it.stock_source === 'CANCELLED';
                        const isChecked = selectedSjItemIds.includes(it.id);
                        const photoUrl = getItemImageUrl(it.item_name);

                        return (
                          <div
                            key={it.id}
                            onClick={() => !isCancelled && toggleItem(it.id)}
                            className={`flex items-center justify-between p-2.5 transition-colors ${
                              isCancelled
                                ? 'opacity-40 bg-slate-100/50 dark:bg-slate-900/20 cursor-not-allowed'
                                : isChecked
                                ? 'bg-blue-50/60 dark:bg-blue-950/20 cursor-pointer'
                                : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              <input
                                type="checkbox"
                                disabled={isCancelled}
                                checked={isChecked}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  toggleItem(it.id);
                                }}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed"
                              />

                              {/* Thumbnail Foto Aset */}
                              <div className="w-8 h-8 rounded-lg overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                {photoUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={photoUrl} alt={it.item_name} className="w-full h-full object-cover" />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </div>

                              {/* Nama & Spesifikasi */}
                              <div className="min-w-0">
                                <div className={`font-semibold truncate text-xs ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                                  {it.item_name}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                                  {it.specification || 'Tidak ada spesifikasi'}
                                </div>
                                {it.notes && (
                                  <div className="mt-1 flex items-center gap-1.5 text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/80 px-2 py-0.5 rounded-md shadow-2xs">
                                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                                    </span>
                                    <FileText className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <span className="italic truncate"><strong className="font-semibold not-italic">Catatan:</strong> {it.notes}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Badge Qty & Source */}
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs">
                                {it.quantity_ordered} {it.unit || 'Unit'}
                              </span>

                              {it.stock_source === 'GUDANG_SCGA' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  Ready Gudang
                                </span>
                              )}
                              {it.stock_source === 'PR_VENDOR' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                                  PR Vendor
                                </span>
                              )}
                              {isCancelled && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                  Dibatalkan
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-slate-400">Tidak ada item terdaftar.</div>
                    )}
                  </div>
                </div>

                {/* DETAIL EKSPEDISI / PENGEMUDI */}
                <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <label className="font-bold text-slate-800 dark:text-slate-200 text-xs block">
                    Informasi Armada &amp; Pengemudi
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Nama Driver</label>
                      <input
                        type="text"
                        placeholder="Contoh: Pak Budi"
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-900 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">No. Polisi Kendaraan</label>
                      <input
                        type="text"
                        placeholder="B 1234 CA"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-900 font-mono text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Ekspedisi / Armada</label>
                      <input
                        type="text"
                        placeholder="Internal CA / Pick-up"
                        value={expedition}
                        onChange={(e) => setExpedition(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Validation Notice */}
                {selectedSjItemIds.length === 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Pilih minimal 1 aset pada checklist di atas untuk dimasukkan ke Surat Jalan.</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t shrink-0">
                <span className="text-[11px] text-slate-400">
                  {selectedSjItemIds.length} item akan dicetak ke Dokumen SJ
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRoForSj(null)}
                    className="rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateSuratJalan}
                    disabled={isSubmitting || selectedSjItemIds.length === 0}
                    className="flex items-center gap-1.5 rounded-full bg-[#0b57d0] text-white px-5 py-2 text-xs font-semibold hover:bg-[#0842a0] disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors"
                  >
                    <Printer className="h-4 w-4" />
                    <span>{isSubmitting ? 'Memproses SJ...' : 'Terbitkan & Cetak Dokumen SJ'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================= */}
      {/* MODAL 4: KONFIRMASI KEDATANGAN (ASET SAMPAI?) */}
      {/* ========================================================= */}
      {selectedRoForArrival && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-md p-6 space-y-4 border rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-amber-600" />
                <div>
                  <h3 className="font-bold text-base">Tahap 7: Aset Sampai di Cabang?</h3>
                  <p className="text-[11px] text-[#747775]">Verifikasi kedatangan fisik armada di outlet tujuan</p>
                </div>
              </div>
              <button onClick={() => setSelectedRoForArrival(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 space-y-1">
                <div><strong>No. RO:</strong> {selectedRoForArrival.ro_number}</div>
                <div><strong>Tujuan Cabang:</strong> {selectedRoForArrival.branch_name}</div>
              </div>
              <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                Apakah muatan barang telah sampai dan diterima secara fisik oleh Store Manager di lokasi outlet?
              </p>
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <button
                type="button"
                onClick={() => handleConfirmArrival(false)}
                disabled={isSubmitting}
                className="flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 text-amber-900 px-4 py-2 text-xs font-semibold hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Belum (Loopback Kirim)</span>
              </button>

              <button
                type="button"
                onClick={() => handleConfirmArrival(true)}
                disabled={isSubmitting}
                className="flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-5 py-2 text-xs font-semibold hover:bg-emerald-700 shadow-sm"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>Ya, Sudah Tiba &rarr; Checklist</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: CHECKLIST PENERIMAAN TOKO & UPDATE SLA */}
      {/* ========================================================= */}
      {selectedRoForChecklist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4 border rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-5 w-5 text-cyan-600" />
                <div>
                  <h3 className="font-bold text-base">Tahap 8 &amp; 9: Checklist Diterima &amp; Update SLA</h3>
                  <p className="text-[11px] text-[#747775]">Store Manager memeriksa fisik dan sistem mengupdate SLA</p>
                </div>
              </div>
              <button onClick={() => setSelectedRoForChecklist(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 space-y-1">
                <div><strong>No. RO:</strong> {selectedRoForChecklist.ro_number} &bull; {selectedRoForChecklist.branch_name}</div>
                <div><strong>Tgl Request:</strong> {formatDateSlash(selectedRoForChecklist.request_date)}</div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Nama PIC Toko Penerima</label>
                  <input
                    type="text"
                    value={picReceiver}
                    onChange={(e) => setPicReceiver(e.target.value)}
                    className="w-full rounded-xl border p-2 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Tanggal Diterima Fisik</label>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full rounded-xl border p-2 bg-slate-50 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold">Cek Fisik Item ({selectedRoForChecklist.items.length} Barang):</div>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {selectedRoForChecklist.items.map((it) => {
                    const chk = checkedItems[it.id] || { qty: it.quantity_ordered, condition: 'BAIK', checked: true };
                    return (
                      <div key={it.id} className="flex items-center justify-between p-2.5 rounded-lg border bg-slate-50 dark:bg-slate-900">
                        <div>
                          <div className="font-semibold">{it.item_name}</div>
                          <div className="text-[10px] text-[#747775]">Dipesan: {it.quantity_ordered} {it.unit || 'unit'}</div>
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            max={it.quantity_ordered}
                            value={chk.qty}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 1;
                              setCheckedItems(prev => ({
                                ...prev,
                                [it.id]: { ...chk, qty: val },
                              }));
                            }}
                            className="w-16 rounded border px-2 py-1 text-xs text-center"
                          />

                          <select
                            value={chk.condition}
                            onChange={(e) => {
                              setCheckedItems(prev => ({
                                ...prev,
                                [it.id]: { ...chk, condition: e.target.value },
                              }));
                            }}
                            className="rounded border px-2 py-1 text-xs font-semibold"
                          >
                            <option value="BAIK">Baik &amp; Lengkap</option>
                            <option value="KURANG">Kuantiti Kurang</option>
                            <option value="RUSAK">Ada Kerusakan Fisik</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setSelectedRoForChecklist(null)}
                className="rounded-full border px-4 py-2 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveChecklistAndComplete}
                disabled={isSubmitting}
                className="flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-5 py-2 text-xs font-semibold hover:bg-emerald-700 shadow-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Selesaikan RO &amp; Catat ke Inventaris</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BUAT RO BARU */}
      {isRoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 border rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-[#0b57d0]" />
                <h3 className="font-bold text-base">Buat Request Order (RO) Baru</h3>
              </div>
              <button onClick={() => setIsRoModalOpen(false)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRo} className="space-y-3 text-xs">
              {/* Pilihan Cabang Outlet Master */}
              <div className="space-y-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-[#1f1f1f] dark:text-[#e3e3e3] flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-[#0b57d0]" />
                    <span>Cabang Outlet Master ({outletList.length} Outlet)</span>
                  </label>
                  <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold shadow-xs ${
                    region === 'KALBAR'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  }`}>
                    Region: {region}
                  </span>
                </div>

                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={outletSearch}
                    onChange={(e) => setOutletSearch(e.target.value)}
                    placeholder="Ketik untuk filter cepat nama cabang..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {outletSearch && (
                    <button
                      type="button"
                      onClick={() => setOutletSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600"
                    >
                      &times;
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Pilih Cabang</label>
                    <select
                      value={branchName}
                      onChange={(e) => {
                        const selectedVal = e.target.value;
                        setBranchName(selectedVal);
                        const matched = outletList.find((o) => (o.branch_name || o.nama) === selectedVal);
                        if (matched && matched.region) {
                          const reg = normalizeRegion(matched.region);
                          setRegion(reg === 'KALBAR' ? 'KALBAR' : 'JABODETABEK');
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 bg-white dark:bg-slate-950 font-medium text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    >
                      <option value="" disabled>-- Pilih Cabang Outlet --</option>
                      {jaboOutlets.length > 0 && (
                        <optgroup label={`JABODETABEK (${jaboOutlets.length} Cabang)`}>
                          {jaboOutlets.map((o) => {
                            const name = o.branch_name || o.nama;
                            return (
                              <option key={o.id || name} value={name}>
                                {name}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                      {kalbarOutlets.length > 0 && (
                        <optgroup label={`KALBAR (${kalbarOutlets.length} Cabang)`}>
                          {kalbarOutlets.map((o) => {
                            const name = o.branch_name || o.nama;
                            return (
                              <option key={o.id || name} value={name}>
                                {name}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                      {otherOutlets.length > 0 && (
                        <optgroup label={`LAINNYA (${otherOutlets.length} Cabang)`}>
                          {otherOutlets.map((o) => {
                            const name = o.branch_name || o.nama;
                            return (
                              <option key={o.id || name} value={name}>
                                {name}
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                      {jaboOutlets.length === 0 && kalbarOutlets.length === 0 && otherOutlets.length === 0 && (
                        <option value="" disabled>Tidak ada outlet yang sesuai</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Target Kirim</label>
                    <input
                      type="date"
                      value={targetDeliveryDate}
                      onChange={(e) => setTargetDeliveryDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 p-2 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Items in RO */}
              <div className="rounded-xl border p-3 space-y-2">
                <div className="font-bold">Item Kebutuhan Outlet ({itemsList.length}):</div>
                <div className="grid grid-cols-12 gap-1.5 items-end">
                  <div className="col-span-6">
                    <label className="block text-[10px] text-[#747775]">Nama Item</label>
                    <input
                      type="text"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Contoh: Chiller, Meja Kasir"
                      className="w-full rounded border p-1.5 text-xs bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] text-[#747775]">Qty</label>
                    <input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) => setItemQty(parseInt(e.target.value) || 1)}
                      className="w-full rounded border p-1.5 text-xs text-center bg-slate-50 dark:bg-slate-900"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[10px] text-[#747775]">Alokasi</label>
                    <select
                      value={stockSource}
                      onChange={(e: any) => setStockSource(e.target.value)}
                      className="w-full rounded border p-1.5 text-xs bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="GUDANG_SCGA">Ready Stock</option>
                      <option value="PR_VENDOR">PR Vendor</option>
                    </select>
                  </div>
                  <div className="col-span-1">
                    <button
                      type="button"
                      onClick={handleAddItemToRo}
                      className="w-full flex items-center justify-center rounded bg-[#0b57d0] py-1.5 text-white"
                    >
                      <PlusCircle className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {itemsList.map((it) => (
                  <div key={it.id} className="flex items-center justify-between py-1 text-xs border-b last:border-0">
                    <span>{it.item_name} &bull; x{it.quantity_ordered} ({it.stock_source})</span>
                    <button
                      type="button"
                      onClick={() => setItemsList(prev => prev.filter(x => x.id !== it.id))}
                      className="text-red-500 font-bold"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsRoModalOpen(false)}
                  className="rounded-full border px-4 py-2 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || itemsList.length === 0}
                  className="rounded-full bg-[#0b57d0] text-white px-5 py-2 font-semibold hover:bg-[#0842a0]"
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Dokumen RO'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TARIK DATA EXCEL PASTE */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="spring-pop panel-card w-full max-w-lg p-6 space-y-4 border rounded-2xl bg-white dark:bg-[#1e1f20] shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-base">Import Data RO by Excel / CSV</h3>
              </div>
              <button onClick={() => setIsExcelModalOpen(false)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs space-y-3">
              <div>
                <label className="block font-bold mb-1">Pilih Cabang Outlet</label>
                <select
                  value={excelBranch}
                  onChange={(e) => setExcelBranch(e.target.value)}
                  className="w-full rounded-xl border p-2 bg-slate-50 dark:bg-slate-900"
                >
                  {outletList.map((o) => (
                    <option key={o.id} value={o.branch_name || o.nama}>
                      {o.branch_name || o.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">Tempel (Paste) Baris Tabel Spreadsheet</label>
                <textarea
                  rows={6}
                  value={excelText}
                  onChange={(e) => setExcelText(e.target.value)}
                  placeholder="Format: Nama Item [Tab/Koma] Kuantiti [Tab/Koma] Alokasi&#10;Contoh:&#10;Chiller 2 Pintu, 1, Ready Stock&#10;Deep Fryer 17L, 2, PR"
                  className="w-full font-mono text-[11px] rounded-xl border p-3 bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setIsExcelModalOpen(false)}
                className="rounded-full border px-4 py-2 font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!excelText.trim()) return;
                  const lines = excelText.trim().split('\n');
                  const parsed: ROItem[] = [];
                  lines.forEach((l) => {
                    const p = l.split(/[,\t]/).map(s => s.trim());
                    if (p[0] && !p[0].toLowerCase().includes('item')) {
                      const qty = parseInt(p[1]) || 1;
                      const isPr = (p[2] || '').toLowerCase().includes('pr');
                      parsed.push({
                        id: `roi-${Date.now()}-${Math.random().toString().slice(-4)}`,
                        item_name: p[0],
                        quantity_ordered: qty,
                        quantity_fulfilled: isPr ? 0 : qty,
                        stock_source: isPr ? 'PR_VENDOR' : 'GUDANG_SCGA',
                      });
                    }
                  });
                  if (parsed.length === 0) {
                    setToast({ type: 'error', message: 'Format teks Excel tidak valid.' });
                    return;
                  }

                  const branch = excelBranch || outletList[0]?.branch_name || 'Outlet';
                  const payload: Partial<RequestOrder> = {
                    ro_number: `RO-CA-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
                    branch_name: branch,
                    region: 'JABODETABEK',
                    requester_name: 'Import Excel Logistik',
                    request_date: new Date().toISOString().split('T')[0],
                    status: 'INPUT_SYSTEM',
                    current_stage: 'REQUEST_ORDER',
                    source_type: 'EXCEL_PASTE',
                    items: parsed,
                  };

                  const res = await fetch('/api/distribution/ro', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                  });
                  const json = await res.json();
                  if (json.success && json.data) {
                    setOrders(prev => [json.data, ...prev]);
                    setIsExcelModalOpen(false);
                    setExcelText('');
                    setToast({ type: 'success', message: `Berhasil membuat ${json.data.ro_number} dengan ${parsed.length} item.` });
                  }
                }}
                className="flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-5 py-2 font-semibold hover:bg-emerald-700"
              >
                <UploadCloud className="h-4 w-4" />
                <span>Simpan Dokumen RO</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: LIGHTBOX PREVIEW GAMBAR ITEM (MASTER ASET)       */}
      {/* ========================================================= */}
      {previewImage && (
        <div 
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setPreviewImage(null)}
        >
          <div 
            className="spring-pop panel-card relative bg-white dark:bg-[#1e1f20] border border-[#e0e2ec] dark:border-[#444746] rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#e0e2ec] dark:border-[#35383a]">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                <ImageIcon className="h-4 w-4 text-[#0b57d0] shrink-0" />
                <h4 className="font-bold text-sm text-[#1f1f1f] dark:text-[#e3e3e3] truncate">
                  {previewImage.title}
                </h4>
              </div>
              <button 
                onClick={() => setPreviewImage(null)} 
                className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="w-full flex items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-black/50 p-2 border border-[#e0e2ec] dark:border-[#35383a]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img 
                src={previewImage.url} 
                alt={previewImage.title} 
                className="max-w-full max-h-[60vh] object-contain rounded-lg shadow-sm" 
              />
            </div>

            {/* Rincian Spesifikasi Item */}
            {(() => {
              const spec = getItemSpecification(previewImage.title);
              return (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#18191a] border border-[#e0e2ec] dark:border-[#35383a] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-600 dark:text-amber-400">Rincian Spesifikasi:</span>
                    <button
                      type="button"
                      onClick={() => {
                        const title = previewImage.title;
                        const currentSpec = getItemSpecification(title) || '';
                        setPreviewImage(null);
                        setEditingSpecItem({ itemName: title, specification: currentSpec });
                      }}
                      className="text-[11px] text-amber-600 hover:underline flex items-center gap-1 font-medium"
                    >
                      <FileEdit className="w-3 h-3" />
                      <span>{spec ? 'Edit Spek' : '+ Tambah Spek'}</span>
                    </button>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                    {spec || <span className="italic text-slate-400">Belum ada rincian spesifikasi untuk item ini.</span>}
                  </p>
                </div>
              );
            })()}

            <div className="flex items-center justify-between text-[11px] text-[#747775] pt-1">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Terhubung dari Sheet Master Aset
              </span>
              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={() => {
                    const target = { itemName: previewImage.title, currentImageUrl: previewImage.url };
                    setPreviewImage(null);
                    setUploadModalTarget(target);
                  }} 
                  className="px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                >
                  <Upload className="w-3 h-3" />
                  <span>Ganti Foto (&le; 100KB)</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setPreviewImage(null)} 
                  className="px-4 py-1.5 rounded-full bg-[#0b57d0] text-white text-xs font-semibold hover:bg-[#0842a0] transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Upload & Kompresi Supabase (< 100 KB) */}
      {uploadModalTarget && (
        <UploadImageModal
          isOpen={!!uploadModalTarget}
          onClose={() => setUploadModalTarget(null)}
          itemName={uploadModalTarget.itemName}
          currentImageUrl={uploadModalTarget.currentImageUrl}
          onUploadSuccess={handleUploadSuccess}
        />
      )}

      {/* Modal Edit Spesifikasi Item */}
      {editingSpecItem && (
        <EditSpecModal
          isOpen={!!editingSpecItem}
          onClose={() => setEditingSpecItem(null)}
          itemName={editingSpecItem.itemName}
          currentSpecification={editingSpecItem.specification}
          onSuccess={handleSpecSuccess}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default RoManagerView;
