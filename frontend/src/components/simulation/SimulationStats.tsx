import React, { useMemo, useEffect } from 'react';
import {
  Server, Activity, Network, Wifi, Shield, Cpu, HardDrive,
  Monitor as MonitorIcon, Smartphone, Printer, Video,
  Heart, AlertTriangle, TrendingUp, Bell,
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { motion } from 'framer-motion';
import { useSimulation } from '../../context/SimulationContext';

const typeIcons: Record<string, React.ReactNode> = {
  router: <Network size={14} className="text-orange-400" />,
  switch: <Server size={14} className="text-indigo-400" />,
  firewall: <Shield size={14} className="text-red-400" />,
  'access-point': <Wifi size={14} className="text-sky-400" />,
  server: <Cpu size={14} className="text-blue-400" />,
  desktop: <MonitorIcon size={14} className="text-cyan-400" />,
  laptop: <HardDrive size={14} className="text-cyan-300" />,
  mobile: <Smartphone size={14} className="text-green-400" />,
  printer: <Printer size={14} className="text-gray-400" />,
  camera: <Video size={14} className="text-pink-400" />,
  storage: <HardDrive size={14} className="text-amber-400" />,
  'load-balancer': <Network size={14} className="text-purple-400" />,
  vpn: <Shield size={14} className="text-red-300" />,
  'iot-sensor': <Activity size={14} className="text-teal-400" />,
};

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-lg px-3 py-2 shadow-xl">
      <p className="text-[10px] text-slate-400 mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-xs font-semibold" style={{ color: entry.color }}>
          {entry.name}: {entry.value}%
        </p>
      ))}
    </div>
  );
};

const SimulationStats: React.FC = () => {
  const { network, scanState, trafficPackets, isTrafficRunning, alerts, calculateHealthScore } = useSimulation();

  useEffect(() => {
    if (network && network.devices.length > 0) {
      calculateHealthScore();
    }
  }, [network?.devices.length, calculateHealthScore]);

  const stats = useMemo(() => {
    if (!network) return null;
    const devices = network.devices;
    const online = devices.filter(d => d.is_online).length;
    const offline = devices.length - online;
    const typeCounts: Record<string, number> = {};
    const vendorCounts: Record<string, number> = {};
    let totalCpu = 0;
    let totalMem = 0;
    let onlineCount = 0;

    devices.forEach(d => {
      typeCounts[d.device_type] = (typeCounts[d.device_type] || 0) + 1;
      vendorCounts[d.vendor] = (vendorCounts[d.vendor] || 0) + 1;
      if (d.is_online) {
        totalCpu += d.cpu_usage;
        totalMem += d.memory_usage;
        onlineCount++;
      }
    });

    const totalVulns = devices.reduce((sum, d) => sum + (d.vulnerabilities?.length || 0), 0);

    return {
      total: devices.length,
      online,
      offline,
      connections: network.connections.length,
      subnets: network.subnets.length,
      vlans: network.vlans?.length ?? 0,
      typeCounts: Object.entries(typeCounts).sort((a, b) => b[1] - a[1]),
      vendorCounts: Object.entries(vendorCounts).sort((a, b) => b[1] - a[1]),
      avgCpu: onlineCount > 0 ? Math.round(totalCpu / onlineCount) : 0,
      avgMem: onlineCount > 0 ? Math.round(totalMem / onlineCount) : 0,
      uptimePercent: devices.length > 0 ? Math.round((online / devices.length) * 100) : 0,
      totalVulns,
    };
  }, [network]);

  const perfHistory = useMemo(() => {
    if (!network?.performanceHistory || network.performanceHistory.length === 0) return [];
    const buckets: Record<number, { cpuSum: number; memSum: number; count: number }> = {};
    network.performanceHistory.forEach(s => {
      const bucket = Math.floor(s.timestamp / 5000) * 5000;
      if (!buckets[bucket]) buckets[bucket] = { cpuSum: 0, memSum: 0, count: 0 };
      buckets[bucket].cpuSum += s.cpu_usage;
      buckets[bucket].memSum += s.memory_usage;
      buckets[bucket].count++;
    });
    return Object.entries(buckets)
      .map(([ts, data]) => ({
        time: new Date(Number(ts)).toLocaleTimeString('tr-TR', { hour12: false, minute: '2-digit', second: '2-digit' }),
        cpu: Math.round(data.cpuSum / data.count),
        memory: Math.round(data.memSum / data.count),
      }))
      .slice(-30);
  }, [network?.performanceHistory]);

  const healthScore = network?.healthScore;
  const unacknowledgedAlerts = alerts.filter(a => !a.acknowledged);

  if (!network || !stats) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <Activity size={48} className="text-slate-700 mx-auto" />
          <p className="text-slate-500 text-sm">İstatistikleri görmek için bir ağ yükleyin.</p>
        </div>
      </div>
    );
  }

  const healthColor = (score: number) => score >= 80 ? 'text-emerald-400' : score >= 60 ? 'text-amber-400' : 'text-red-400';
  const healthBg = (score: number) => score >= 80 ? 'from-emerald-500 to-cyan-500' : score >= 60 ? 'from-amber-500 to-orange-500' : 'from-red-500 to-rose-500';

  return (
    <div className="p-6 space-y-6 overflow-y-auto h-full scrollbar-thin scrollbar-thumb-slate-800">
      {/* Health Score Banner */}
      {healthScore && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-slate-800/60 backdrop-blur-sm rounded-2xl border border-slate-700/50 p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Heart size={16} className={healthColor(healthScore.overall)} />
              Ağ Sağlık Puanı
            </h4>
            <span className={`text-3xl font-black ${healthColor(healthScore.overall)}`}>{healthScore.overall}</span>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-4">
            {[
              { label: 'Erişilebilirlik', value: healthScore.availability, icon: <Activity size={14} /> },
              { label: 'Performans', value: healthScore.performance, icon: <TrendingUp size={14} /> },
              { label: 'Güvenlik', value: healthScore.security, icon: <Shield size={14} /> },
            ].map(metric => (
              <div key={metric.label} className="bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
                <div className="flex items-center gap-1.5 mb-2">
                  <span className={healthColor(metric.value)}>{metric.icon}</span>
                  <span className="text-[9px] text-slate-500 uppercase">{metric.label}</span>
                </div>
                <div className={`text-lg font-bold ${healthColor(metric.value)}`}>{metric.value}%</div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                  <div className={`h-full bg-gradient-to-r ${healthBg(metric.value)} rounded-full transition-all duration-700`}
                    style={{ width: `${metric.value}%` }} />
                </div>
              </div>
            ))}
          </div>
          {healthScore.details.length > 0 && (
            <div className="space-y-1">
              {healthScore.details.map((detail, i) => (
                <div key={i} className="flex items-center gap-2 text-[10px] text-slate-400">
                  <span className="w-1 h-1 rounded-full bg-slate-600" />
                  {detail}
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* Top Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Toplam Cihaz', value: stats.total, color: 'border-blue-500/20', icon: <Server size={18} className="text-blue-400" /> },
          { label: 'Çevrimiçi', value: stats.online, color: 'border-emerald-500/20', icon: <Activity size={18} className="text-emerald-400" /> },
          { label: 'Çevrimdışı', value: stats.offline, color: 'border-red-500/20', icon: <Activity size={18} className="text-red-400" /> },
          { label: 'Bağlantı', value: stats.connections, color: 'border-indigo-500/20', icon: <Network size={18} className="text-indigo-400" /> },
          { label: 'Subnet', value: stats.subnets, color: 'border-amber-500/20', icon: <Wifi size={18} className="text-amber-400" /> },
          { label: 'Güv. Açığı', value: stats.totalVulns, color: stats.totalVulns > 0 ? 'border-red-500/30' : 'border-slate-700/20', icon: <AlertTriangle size={18} className={stats.totalVulns > 0 ? 'text-red-400' : 'text-slate-600'} /> },
        ].map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`bg-slate-800/60 backdrop-blur-sm p-4 rounded-xl border ${card.color} hover:border-opacity-60 transition-all`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-slate-900/50">{card.icon}</div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">{card.label}</p>
                <p className="text-2xl font-bold text-white">{card.value}</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Alerts Summary */}
      {unacknowledgedAlerts.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-amber-950/20 backdrop-blur-sm rounded-xl border border-amber-500/20 p-4"
        >
          <div className="flex items-center gap-2 mb-3">
            <Bell size={16} className="text-amber-400" />
            <h4 className="text-sm font-bold text-amber-400">{unacknowledgedAlerts.length} Aktif Uyarı</h4>
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
            {unacknowledgedAlerts.slice(0, 10).map(alert => (
              <div key={alert.id} className="flex items-center gap-2 text-[10px] py-1">
                <span className={`w-1.5 h-1.5 rounded-full ${alert.severity === 'critical' ? 'bg-red-400' : 'bg-amber-400'}`} />
                <span className="text-slate-300 flex-1">{alert.message}</span>
                <span className="text-slate-600">{new Date(alert.timestamp).toLocaleTimeString('tr-TR')}</span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Performance History Chart */}
      {perfHistory.length > 2 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-slate-800/60 backdrop-blur-sm rounded-xl border border-slate-700/50 p-5"
        >
          <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-emerald-500" />
            Performans Geçmişi
          </h4>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={perfHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#475569" fontSize={9} />
                <YAxis stroke="#475569" fontSize={9} domain={[0, 100]} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="cpu" name="CPU" stroke="#06b6d4" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="memory" name="RAM" stroke="#3b82f6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 mt-2 justify-center">
            <span className="text-[9px] text-slate-500 flex items-center gap-1"><span className="w-3 h-0.5 bg-cyan-500 rounded" /> CPU</span>
            <span className="text-[9px] text-slate-500 flex items-center gap-1"><span className="w-3 h-0.5 bg-blue-500 rounded" /> RAM</span>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Avg Performance */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/60 backdrop-blur-sm rounded-xl border border-slate-700/50 p-5"
        >
          <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-cyan-500" />
            Ortalama Performans
          </h4>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">CPU Kullanımı</span>
                <span className="text-cyan-400 font-bold">{stats.avgCpu}%</span>
              </div>
              <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${stats.avgCpu}%` }}
                  transition={{ delay: 0.4, duration: 0.8 }}
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full" />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">RAM Kullanımı</span>
                <span className="text-blue-400 font-bold">{stats.avgMem}%</span>
              </div>
              <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${stats.avgMem}%` }}
                  transition={{ delay: 0.5, duration: 0.8 }}
                  className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full" />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Uptime Oranı</span>
                <span className="text-emerald-400 font-bold">{stats.uptimePercent}%</span>
              </div>
              <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                <motion.div initial={{ width: 0 }} animate={{ width: `${stats.uptimePercent}%` }}
                  transition={{ delay: 0.6, duration: 0.8 }}
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full" />
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-700/50 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Tarama Durumu</span>
              <span className={`font-bold ${
                scanState.status === 'scanning' ? 'text-cyan-400' :
                scanState.status === 'completed' ? 'text-emerald-400' : 'text-slate-600'
              }`}>
                {scanState.status === 'idle' ? 'Bekleniyor' :
                 scanState.status === 'scanning' ? 'Aktif' :
                 scanState.status === 'completed' ? 'Tamamlandı' : 'Duraklatıldı'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Trafik Durumu</span>
              <span className={`font-bold flex items-center gap-1 ${isTrafficRunning ? 'text-emerald-400' : 'text-slate-600'}`}>
                {isTrafficRunning && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                {isTrafficRunning ? `Aktif (${trafficPackets.length})` : 'Durduruldu'}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Device Types */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-800/60 backdrop-blur-sm rounded-xl border border-slate-700/50 p-5"
        >
          <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-indigo-500" />
            Cihaz Türleri
          </h4>
          <div className="space-y-2">
            {stats.typeCounts.map(([type, count]) => (
              <div key={type} className="flex items-center gap-3 bg-slate-900/40 rounded-lg px-3 py-2">
                {typeIcons[type] || <Server size={14} className="text-slate-500" />}
                <span className="text-xs text-slate-300 flex-1 capitalize">{type}</span>
                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500/60 rounded-full"
                      style={{ width: `${(count / stats.total) * 100}%` }} />
                  </div>
                  <span className="text-xs font-bold text-white w-6 text-right">{count}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Vendors */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-slate-800/60 backdrop-blur-sm rounded-xl border border-slate-700/50 p-5"
        >
          <h4 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-amber-500" />
            Üreticiler
          </h4>
          <div className="space-y-2">
            {stats.vendorCounts.map(([vendor, count]) => (
              <div key={vendor} className="flex items-center gap-3 bg-slate-900/40 rounded-lg px-3 py-2">
                <span className="text-xs text-slate-300 flex-1">{vendor}</span>
                <div className="flex items-center gap-2">
                  <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500/60 rounded-full"
                      style={{ width: `${(count / stats.total) * 100}%` }} />
                  </div>
                  <span className="text-xs font-bold text-white w-6 text-right">{count}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-700/50">
            <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Subnet'ler</h5>
            <div className="flex flex-wrap gap-1.5">
              {network.subnets.map(s => (
                <span key={s} className="text-[10px] bg-slate-900/70 text-slate-400 px-2 py-1 rounded-lg border border-slate-800/50 font-mono">
                  {s}
                </span>
              ))}
            </div>
          </div>

          {stats.vlans > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-700/50">
              <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">VLAN'lar</h5>
              <div className="flex flex-wrap gap-1.5">
                {network.vlans?.map(v => (
                  <span key={v.id} className="text-[10px] px-2 py-1 rounded-lg border border-slate-800/50 font-mono" style={{ color: v.color, borderColor: `${v.color}30` }}>
                    VLAN {v.id}: {v.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default SimulationStats;
