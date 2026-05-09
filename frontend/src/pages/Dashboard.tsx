import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { Server, Activity, Download, Radar, TrendingUp, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';
import { API_ENDPOINTS } from '../config';
import { useAuth } from '../context/AuthContext';
import { useDiscovery } from '../context/DiscoveryContext';
import { useToast } from '../context/ToastContext';
import { Device } from '../types/network';
import Breadcrumb from '../components/ui/Breadcrumb';
import { SkeletonCard } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';
import { downloadBlob } from '../utils/downloadBlob';

interface StatCardProps {
  icon: React.ReactNode;
  title: string;
  value: number;
  suffix?: string;
  color: 'blue' | 'green' | 'cyan' | 'purple';
  delay?: number;
}

const colorMap = {
  blue: {
    iconBg: 'bg-blue-500/15',
    iconText: 'text-blue-400',
    border: 'border-blue-500/20',
    glow: 'group-hover:shadow-blue-500/10',
  },
  green: {
    iconBg: 'bg-emerald-500/15',
    iconText: 'text-emerald-400',
    border: 'border-emerald-500/20',
    glow: 'group-hover:shadow-emerald-500/10',
  },
  cyan: {
    iconBg: 'bg-cyan-500/15',
    iconText: 'text-cyan-400',
    border: 'border-cyan-500/20',
    glow: 'group-hover:shadow-cyan-500/10',
  },
  purple: {
    iconBg: 'bg-purple-500/15',
    iconText: 'text-purple-400',
    border: 'border-purple-500/20',
    glow: 'group-hover:shadow-purple-500/10',
  },
};

const StatCard: React.FC<StatCardProps> = ({ icon, title, value, suffix, color, delay = 0 }) => {
  const c = colorMap[color];
  const animatedValue = useAnimatedCounter(value);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: 'easeOut' }}
      className={`group bg-slate-800/60 backdrop-blur-sm p-5 rounded-xl border ${c.border} hover:border-opacity-60 flex items-center gap-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${c.glow} cursor-default`}
    >
      <div className={`p-3.5 rounded-xl ${c.iconBg} ${c.iconText} transition-transform duration-300 group-hover:scale-110`}>
        {icon}
      </div>
      <div>
        <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">{title}</p>
        <p className="text-2xl font-bold text-white mt-0.5 tabular-nums">
          {animatedValue}{suffix}
        </p>
      </div>
    </motion.div>
  );
};

interface DashboardStats {
  totalDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  vendors: { name: string; value: number }[];
  osTypes: { name: string; value: number }[];
}

const CHART_COLORS = ['#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#10b981', '#f59e0b', '#ef4444'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-sm font-semibold" style={{ color: entry.color || '#06b6d4' }}>
          {entry.value}
        </p>
      ))}
    </div>
  );
};

const Dashboard: React.FC = () => {
  const { isScannerRunning, discoveryStatus } = useDiscovery();
  const { user, activeOrgId } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats>({
    totalDevices: 0,
    onlineDevices: 0,
    offlineDevices: 0,
    vendors: [],
    osTypes: []
  });
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (signal: AbortSignal) => {
    try {
      const res = await axios.get<Device[]>(API_ENDPOINTS.DEVICES, { signal });
      const devices = Array.isArray(res.data) ? res.data : [];

      const vendorCount: Record<string, number> = {};
      const osCount: Record<string, number> = {};

      for (const d of devices) {
        const vendorKey = d?.vendor || 'Bilinmiyor';
        const osKey = d?.os_family || 'Bilinmiyor';
        vendorCount[vendorKey] = (vendorCount[vendorKey] || 0) + 1;
        osCount[osKey] = (osCount[osKey] || 0) + 1;
      }

      const online = devices.filter(d => d?.is_online).length;

      setStats({
        totalDevices: devices.length,
        onlineDevices: online,
        offlineDevices: devices.length - online,
        vendors: Object.entries(vendorCount).map(([name, value]) => ({ name, value })),
        osTypes: Object.entries(osCount).map(([name, value]) => ({ name, value }))
      });
    } catch (err) {
      if (!axios.isCancel(err)) {
        console.error("Veri çekme hatası:", err);
        toast?.error?.("Veri alınırken hata oluştu.");
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (discoveryStatus === "running" || discoveryStatus === "paused") {
      const controller = new AbortController();
      fetchData(controller.signal);
      return () => controller.abort();
    }
  }, [discoveryStatus, fetchData]);

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal);

    const interval = setInterval(() => {
      const c = new AbortController();
      fetchData(c.signal).catch(() => {});
    }, 5000);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [activeOrgId, user, fetchData]);

  const handleExportHealth = async () => {
    try {
      await downloadBlob(
        `${API_ENDPOINTS.REPORTS}/health/excel`,
        `health_report_${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      toast?.success?.("Sağlık raporu indiriliyor...");
    } catch {
      toast?.error?.("Rapor oluşturulamadı.");
    }
  };

  const uptimePercent = stats.totalDevices > 0
    ? Math.round((stats.onlineDevices / stats.totalDevices) * 100)
    : 0;

  return (
    <div className="p-8 space-y-8">
      <Breadcrumb items={[{ label: 'Dashboard' }]} />

      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl font-bold text-white">Genel Bakış</h2>
          <p className="text-slate-400 mt-1">Sistem durumu ve ağ özetleri</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleExportHealth}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-xl transition-all duration-200 font-medium text-sm active:scale-95"
          >
            <Download size={16} /> Sağlık Raporu
          </button>

          {user?.role === 'admin' && (
            <button
              onClick={() => navigate('/topology')}
              className="relative overflow-hidden px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold flex items-center gap-2.5 shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 hover:from-cyan-500 hover:to-blue-500 transition-all duration-300 active:scale-95 group"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
              <Radar size={18} />
              <span>Tarama Konsoluna Git</span>
            </button>
          )}
        </div>
      </div>

      {(discoveryStatus === "running" || discoveryStatus === "paused" || isScannerRunning) && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="bg-cyan-900/20 border border-cyan-500/30 rounded-xl p-4 flex justify-between items-center"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-cyan-500/15 rounded-xl">
              <Activity className="text-cyan-400 animate-pulse" size={20} />
            </div>
            <div>
              <h4 className="text-white font-semibold">
                {isScannerRunning ? "Ağ Taraması Çalışıyor" : "Ağ Keşfi Devam Ediyor"}
              </h4>
              <p className="text-cyan-300/80 text-sm">
                {isScannerRunning
                  ? "Arka planda tarama yapılıyor... Sonuçlar birazdan cihaz listesine yansıyacak."
                  : (discoveryStatus === "paused"
                      ? "Yetkilendirme bekleniyor... (Lütfen Topoloji sayfasına gidin)"
                      : "Topoloji taraması aktif. Cihazlar listeye ekleniyor..."
                    )
                }
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate(isScannerRunning ? '/devices' : '/topology')}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-sm font-semibold flex items-center transition-all duration-200 shadow-lg active:scale-95"
          >
            {isScannerRunning ? 'Cihazları Gör' : 'Detayları İzle'}
          </button>
        </motion.div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : stats.totalDevices === 0 ? (
        <EmptyState
          icon={Server}
          title="Henüz Cihaz Bulunamadı"
          description="Ağ keşfini başlatarak cihazlarınızı topolojiye ekleyin. Keşif tamamlandıktan sonra burada istatistikler görünecektir."
          action={{ label: 'Topolojiye Git', onClick: () => navigate('/topology') }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard icon={<Server size={22} />} title="Toplam Cihaz" value={stats.totalDevices} color="blue" delay={0} />
            <StatCard icon={<Activity size={22} />} title="Çevrimiçi" value={stats.onlineDevices} color="green" delay={0.05} />
            <StatCard icon={<AlertTriangle size={22} />} title="Çevrimdışı" value={stats.offlineDevices} color="purple" delay={0.1} />
            <StatCard icon={<TrendingUp size={22} />} title="Uptime Oranı" value={uptimePercent} suffix="%" color="cyan" delay={0.15} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.4 }}
              className="bg-slate-800/60 backdrop-blur-sm p-6 rounded-xl border border-slate-700/50 hover:border-slate-600/50 transition-colors duration-300"
            >
              <h3 className="text-base font-semibold text-white mb-6 flex items-center gap-2">
                <div className="w-1 h-4 rounded-full bg-cyan-500" />
                Cihaz Dağılımı (Vendor)
              </h3>
              <div className="h-72">
                {stats.vendors.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.vendors}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={95}
                        paddingAngle={4}
                        dataKey="value"
                        stroke="none"
                        label={({ name, percent }: any) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                      >
                        {stats.vendors.map((_, index) => (
                          <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-sm">
                    Vendor verisi mevcut değil
                  </div>
                )}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="bg-slate-800/60 backdrop-blur-sm p-6 rounded-xl border border-slate-700/50 hover:border-slate-600/50 transition-colors duration-300"
            >
              <h3 className="text-base font-semibold text-white mb-6 flex items-center gap-2">
                <div className="w-1 h-4 rounded-full bg-blue-500" />
                İşletim Sistemleri
              </h3>
              <div className="h-72">
                {stats.osTypes.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.osTypes} barSize={32}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} />
                      <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(6, 182, 212, 0.05)' }} />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                        {stats.osTypes.map((_, index) => (
                          <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-sm">
                    İşletim sistemi verisi mevcut değil
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {stats.onlineDevices > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.4 }}
              className="bg-slate-800/60 backdrop-blur-sm p-6 rounded-xl border border-slate-700/50"
            >
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                <div className="w-1 h-4 rounded-full bg-emerald-500" />
                Ağ Durumu Özeti
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Uptime Oranı</span>
                    <span className="text-sm font-bold text-emerald-400">{uptimePercent}%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${uptimePercent}%` }}
                      transition={{ delay: 0.6, duration: 1, ease: 'easeOut' }}
                      className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full"
                    />
                  </div>
                </div>
                <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Vendor Çeşitliliği</span>
                    <span className="text-sm font-bold text-blue-400">{stats.vendors.length}</span>
                  </div>
                  <div className="flex gap-1">
                    {stats.vendors.slice(0, 6).map((v, i) => (
                      <div
                        key={i}
                        className="h-2 rounded-full flex-1"
                        style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                        title={`${v.name}: ${v.value}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-700/30">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">OS Dağılımı</span>
                    <span className="text-sm font-bold text-purple-400">{stats.osTypes.length}</span>
                  </div>
                  <div className="flex gap-1">
                    {stats.osTypes.slice(0, 6).map((o, i) => (
                      <div
                        key={i}
                        className="h-2 rounded-full flex-1"
                        style={{ backgroundColor: CHART_COLORS[(i + 2) % CHART_COLORS.length] }}
                        title={`${o.name}: ${o.value}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
};

export default Dashboard;
