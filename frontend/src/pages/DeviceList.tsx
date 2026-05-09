import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Search, Filter, RefreshCw, Trash2, ChevronRight, X, Download,
  ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronsLeft, ChevronsRight, Server
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { API_ENDPOINTS } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { determineDeviceType } from '../utils/deviceHelpers';
import { Device } from '../types/network';
import Breadcrumb from '../components/ui/Breadcrumb';
import { SkeletonTable } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { downloadBlob } from '../utils/downloadBlob';

type SortKey = 'ip' | 'hostname' | 'vendor' | 'os_family' | 'is_online';
type SortDir = 'asc' | 'desc';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const DeviceList: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterVendor, setFilterVendor] = useState('all');

  const [sortKey, setSortKey] = useState<SortKey>('ip');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const fetchDevices = async () => {
    setLoading(true);
    try {
      const res = await axios.get<Device[]>(API_ENDPOINTS.DEVICES);
      setDevices(res.data);
    } catch {
      toast.error("Cihaz listesi alınamadı.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDevices(); }, []);

  const handleExport = async () => {
    try {
      await downloadBlob(
        `${API_ENDPOINTS.REPORTS}/inventory/excel`,
        `inventory_report_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast.success("Rapor indiriliyor...");
    } catch {
      toast.error("Rapor oluşturulamadı.");
    }
  };

  const vendors = useMemo(() => {
    const v = new Set(devices.map(d => d.vendor || 'Unknown').filter(v => v !== 'Unknown'));
    return Array.from(v).sort();
  }, [devices]);

  const deviceTypes = useMemo(() => {
    const t = new Set(devices.map(d => determineDeviceType(d)));
    return Array.from(t).sort();
  }, [devices]);

  const deleteDevice = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!window.confirm("Bu cihazı silmek istediğinize emin misiniz?")) return;
    try {
      await axios.delete(`${API_ENDPOINTS.DEVICES}/${id}`);
      setDevices(prev => prev.filter(d => d.id !== id));
      setSelectedIds(prev => { const next = new Set(prev); next.delete(id); return next; });
      toast.info("Cihaz silindi.");
    } catch {
      toast.error("Cihaz silinemedi. Yetkiniz olmayabilir.");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`${selectedIds.size} cihazı silmek istediğinize emin misiniz?`)) return;
    const ids = Array.from(selectedIds);
    let successCount = 0;
    for (const id of ids) {
      try {
        await axios.delete(`${API_ENDPOINTS.DEVICES}/${id}`);
        successCount++;
      } catch { /* skip */ }
    }
    setDevices(prev => prev.filter(d => !selectedIds.has(d.id)));
    setSelectedIds(new Set());
    toast.success(`${successCount} cihaz silindi.`);
  };

  const filteredDevices = useMemo(() => {
    return devices.filter(d => {
      const searchLower = search.toLowerCase();
      const matchesSearch =
        d.ip.includes(searchLower) ||
        (d.hostname && d.hostname.toLowerCase().includes(searchLower)) ||
        (d.vendor && d.vendor.toLowerCase().includes(searchLower)) ||
        (d.mac && d.mac.toLowerCase().includes(searchLower));
      if (!matchesSearch) return false;

      if (filterStatus !== 'all') {
        if (filterStatus === 'online' && !d.is_online) return false;
        if (filterStatus === 'offline' && d.is_online) return false;
      }
      if (filterVendor !== 'all' && (d.vendor || 'Unknown') !== filterVendor) return false;
      if (filterType !== 'all' && determineDeviceType(d) !== filterType) return false;

      return true;
    });
  }, [devices, search, filterStatus, filterVendor, filterType]);

  const sortedDevices = useMemo(() => {
    const sorted = [...filteredDevices];
    sorted.sort((a, b) => {
      let aVal: any, bVal: any;
      switch (sortKey) {
        case 'ip':
          aVal = a.ip.split('.').map(n => n.padStart(3, '0')).join('.');
          bVal = b.ip.split('.').map(n => n.padStart(3, '0')).join('.');
          break;
        case 'hostname':
          aVal = (a.hostname || '').toLowerCase();
          bVal = (b.hostname || '').toLowerCase();
          break;
        case 'vendor':
          aVal = (a.vendor || '').toLowerCase();
          bVal = (b.vendor || '').toLowerCase();
          break;
        case 'os_family':
          aVal = (a.os_family || '').toLowerCase();
          bVal = (b.os_family || '').toLowerCase();
          break;
        case 'is_online':
          aVal = a.is_online ? 1 : 0;
          bVal = b.is_online ? 1 : 0;
          break;
        default:
          aVal = ''; bVal = '';
      }
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredDevices, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedDevices.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedDevices = sortedDevices.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus, filterType, filterVendor, pageSize]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return <ArrowUpDown size={13} className="text-slate-600" />;
    return sortDir === 'asc'
      ? <ArrowUp size={13} className="text-cyan-400" />
      : <ArrowDown size={13} className="text-cyan-400" />;
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === paginatedDevices.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedDevices.map(d => d.id)));
    }
  };

  const clearFilters = () => {
    setSearch('');
    setFilterStatus('all');
    setFilterType('all');
    setFilterVendor('all');
  };

  const hasActiveFilters = filterStatus !== 'all' || filterType !== 'all' || filterVendor !== 'all';

  return (
    <div className="p-8">
      <Breadcrumb items={[{ label: 'Cihaz Envanteri' }]} />

      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-3xl font-bold text-white">Cihaz Envanteri</h2>
          <p className="text-slate-400 mt-1">
            Ağınızdaki toplam <span className="text-slate-200 font-semibold">{devices.length}</span> cihaz
            {filteredDevices.length !== devices.length && (
              <span className="text-cyan-400"> (filtrelenmiş: {filteredDevices.length})</span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {selectedIds.size > 0 && user?.role === 'admin' && (
            <motion.button
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={handleBulkDelete}
              className="flex items-center gap-2 px-4 py-2.5 bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-600/30 rounded-xl transition-all text-sm font-medium active:scale-95"
            >
              <Trash2 size={16} /> {selectedIds.size} Seçili Sil
            </motion.button>
          )}
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-xl transition-all text-sm font-medium active:scale-95"
          >
            <Download size={16} /> Excel
          </button>
          <button
            onClick={fetchDevices}
            className="p-2.5 bg-slate-800/60 hover:bg-slate-700/60 rounded-xl border border-slate-700/50 text-slate-300 transition-all active:scale-95"
            title="Listeyi Yenile"
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="bg-slate-800/40 backdrop-blur-sm p-4 rounded-xl border border-slate-700/50 mb-6 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-cyan-400 transition-colors duration-200" size={18} />
            <input
              type="text"
              placeholder="IP, Hostname, MAC veya Marka ara..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-900/60 border border-slate-700/50 rounded-xl pl-10 pr-10 py-2.5 text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 transition-all duration-200"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                <X size={16} />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`px-4 py-2.5 border rounded-xl flex items-center gap-2 transition-all duration-200 text-sm font-medium ${
              showFilters
                ? 'bg-cyan-600/20 border-cyan-500/50 text-cyan-400'
                : 'bg-slate-900/60 border-slate-700/50 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Filter size={16} />
            Filtreler
            {hasActiveFilters && (
              <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            )}
          </button>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-slate-700/30">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Durum</label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="bg-slate-900/60 border border-slate-700/50 rounded-xl px-3 py-2.5 text-sm text-white focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none transition-all"
                  >
                    <option value="all">Tümü</option>
                    <option value="online">Online (Aktif)</option>
                    <option value="offline">Offline (Pasif)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Cihaz Tipi</label>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="bg-slate-900/60 border border-slate-700/50 rounded-xl px-3 py-2.5 text-sm text-white focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none transition-all capitalize"
                  >
                    <option value="all">Tümü</option>
                    {deviceTypes.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Marka / Üretici</label>
                  <select
                    value={filterVendor}
                    onChange={(e) => setFilterVendor(e.target.value)}
                    className="bg-slate-900/60 border border-slate-700/50 rounded-xl px-3 py-2.5 text-sm text-white focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none transition-all"
                  >
                    <option value="all">Tümü</option>
                    {vendors.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    onClick={clearFilters}
                    className="w-full px-4 py-2.5 bg-slate-700/50 hover:bg-slate-600/50 text-slate-200 rounded-xl text-sm transition-all flex items-center justify-center gap-2 active:scale-95"
                  >
                    <X size={14} /> Temizle
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {loading ? (
        <SkeletonTable rows={8} />
      ) : filteredDevices.length === 0 ? (
        devices.length === 0 ? (
          <EmptyState
            icon={Server}
            title="Cihaz Envanteri Boş"
            description="Ağ keşfini başlatarak cihazlarınızı otomatik olarak envantere ekleyin."
            action={{ label: 'Topolojiye Git', onClick: () => navigate('/topology') }}
          />
        ) : (
          <EmptyState
            icon={Search}
            title="Sonuç Bulunamadı"
            description="Arama kriterleriyle eşleşen cihaz bulunamadı. Filtreleri değiştirmeyi deneyin."
            action={{ label: 'Filtreleri Temizle', onClick: clearFilters }}
          />
        )
      ) : (
        <>
          <div className="bg-slate-800/40 backdrop-blur-sm rounded-xl border border-slate-700/50 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-900/60 text-slate-400 text-xs uppercase tracking-wider">
                  <tr>
                    {user?.role === 'admin' && (
                      <th className="p-4 w-10 border-b border-slate-700/50">
                        <input
                          type="checkbox"
                          checked={selectedIds.size === paginatedDevices.length && paginatedDevices.length > 0}
                          onChange={toggleSelectAll}
                          className="rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500/30 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="p-4 border-b border-slate-700/50 cursor-pointer select-none hover:text-slate-200 transition-colors" onClick={() => handleSort('ip')}>
                      <span className="flex items-center gap-1.5">IP Adresi <SortIcon column="ip" /></span>
                    </th>
                    <th className="p-4 border-b border-slate-700/50 cursor-pointer select-none hover:text-slate-200 transition-colors" onClick={() => handleSort('hostname')}>
                      <span className="flex items-center gap-1.5">Hostname <SortIcon column="hostname" /></span>
                    </th>
                    <th className="p-4 border-b border-slate-700/50 cursor-pointer select-none hover:text-slate-200 transition-colors" onClick={() => handleSort('vendor')}>
                      <span className="flex items-center gap-1.5">MAC & Vendor <SortIcon column="vendor" /></span>
                    </th>
                    <th className="p-4 border-b border-slate-700/50 cursor-pointer select-none hover:text-slate-200 transition-colors" onClick={() => handleSort('os_family')}>
                      <span className="flex items-center gap-1.5">OS <SortIcon column="os_family" /></span>
                    </th>
                    <th className="p-4 border-b border-slate-700/50 cursor-pointer select-none hover:text-slate-200 transition-colors" onClick={() => handleSort('is_online')}>
                      <span className="flex items-center gap-1.5">Durum <SortIcon column="is_online" /></span>
                    </th>
                    <th className="p-4 border-b border-slate-700/50">Portlar</th>
                    <th className="p-4 border-b border-slate-700/50 w-20">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/30 text-sm text-slate-300">
                  {paginatedDevices.map((device) => (
                    <tr
                      key={device.id}
                      onClick={() => navigate(`/devices/${device.id}`)}
                      className={`hover:bg-slate-700/30 transition-colors duration-150 group cursor-pointer ${
                        selectedIds.has(device.id) ? 'bg-cyan-900/10' : ''
                      }`}
                    >
                      {user?.role === 'admin' && (
                        <td className="p-4" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(device.id)}
                            onChange={() => toggleSelect(device.id)}
                            className="rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500/30 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="p-4 font-mono text-cyan-300 font-medium">{device.ip}</td>
                      <td className="p-4 text-slate-300">{device.hostname || <span className="text-slate-600">-</span>}</td>
                      <td className="p-4">
                        <div className="font-mono text-slate-500 text-xs">{device.mac}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{device.vendor}</div>
                      </td>
                      <td className="p-4">
                        {device.os_family ? (
                          <span className="flex items-center gap-2">
                            {device.os_family}
                            <span className="text-[10px] px-1.5 py-0.5 bg-slate-700/50 rounded text-slate-400">
                              %{device.os_accuracy}
                            </span>
                          </span>
                        ) : <span className="text-slate-600">-</span>}
                      </td>
                      <td className="p-4">
                        {device.is_online ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/15 text-emerald-400 rounded-full text-xs font-semibold border border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-500/15 text-red-400 rounded-full text-xs font-semibold border border-red-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                            Offline
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap gap-1">
                          {device.services?.slice(0, 6).map((s, i) => (
                            <span
                              key={i}
                              title={`${s.service_name} (${s.version || ''})`}
                              className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded text-[10px] cursor-help hover:bg-blue-500/20 transition-colors"
                            >
                              {s.port}
                            </span>
                          ))}
                          {device.services && device.services.length > 6 && (
                            <span className="px-1.5 py-0.5 bg-slate-700/50 text-slate-400 rounded text-[10px]">
                              +{device.services.length - 6}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1">
                          <button className="p-1.5 text-slate-500 hover:text-cyan-400 transition-colors rounded-lg hover:bg-cyan-400/10">
                            <ChevronRight size={16} />
                          </button>
                          {user?.role === 'admin' && (
                            <button
                              onClick={(e) => deleteDevice(e, device.id)}
                              className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                              title="Cihazı Sil"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 px-1">
            <div className="flex items-center gap-3 text-sm text-slate-400">
              <span>Sayfa başı:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="bg-slate-800/60 border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-sm text-white focus:border-cyan-500/50 outline-none transition-all"
              >
                {PAGE_SIZE_OPTIONS.map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <span className="text-slate-500">
                {(safeCurrentPage - 1) * pageSize + 1}-{Math.min(safeCurrentPage * pageSize, sortedDevices.length)} / {sortedDevices.length}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage === 1}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-90"
              >
                <ChevronsLeft size={16} />
              </button>
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={safeCurrentPage === 1}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-90"
              >
                <ChevronLeft size={16} />
              </button>

              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (safeCurrentPage <= 3) {
                  pageNum = i + 1;
                } else if (safeCurrentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = safeCurrentPage - 2 + i;
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-9 h-9 rounded-lg text-sm font-medium transition-all active:scale-90 ${
                      safeCurrentPage === pageNum
                        ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/20'
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage === totalPages}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-90"
              >
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage === totalPages}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 disabled:opacity-30 disabled:cursor-not-allowed transition-all active:scale-90"
              >
                <ChevronsRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default DeviceList;
