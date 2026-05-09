import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Play, Square, Trash2, Filter, ArrowUpDown, Download, Radio,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie,
} from 'recharts';
import { useVirtualizer } from '@tanstack/react-virtual';
import { motion } from 'framer-motion';
import { useSimulation } from '../../context/SimulationContext';
import { TrafficProfile } from '../../types/simulation';

const PROTOCOL_COLORS: Record<string, string> = {
  TCP: '#06b6d4',
  UDP: '#8b5cf6',
  HTTP: '#3b82f6',
  HTTPS: '#10b981',
  DNS: '#f59e0b',
  ICMP: '#ec4899',
  ARP: '#64748b',
  SSH: '#f97316',
};

const TRAFFIC_PROFILES: { id: TrafficProfile; label: string; desc: string }[] = [
  { id: 'random', label: 'Rastgele', desc: 'Eşit dağılımlı rastgele trafik' },
  { id: 'office', label: 'Ofis', desc: 'HTTP/HTTPS ağırlıklı ofis trafiği' },
  { id: 'database', label: 'Veritabanı', desc: 'TCP/SSH ağırlıklı DB trafiği' },
  { id: 'iot-telemetry', label: 'IoT Telemetri', desc: 'UDP ağırlıklı sensör verisi' },
  { id: 'ddos-attack', label: 'DDoS Saldırı', desc: 'Yoğun çok protokollü saldırı trafiği' },
  { id: 'web-heavy', label: 'Web Ağırlıklı', desc: 'HTTPS/HTTP yoğun trafik' },
];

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

const TrafficSimulator: React.FC = () => {
  const { network, trafficPackets, isTrafficRunning, trafficProfile, startTraffic, stopTraffic, clearTraffic, setTrafficProfile } = useSimulation();
  const [filterProtocol, setFilterProtocol] = useState<string>('');
  const [filterIp, setFilterIp] = useState('');
  const parentRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const filtered = useMemo(() => {
    let pkts = trafficPackets;
    if (filterProtocol) pkts = pkts.filter(p => p.protocol === filterProtocol);
    if (filterIp) pkts = pkts.filter(p => p.sourceIp.includes(filterIp) || p.destIp.includes(filterIp));
    return pkts;
  }, [trafficPackets, filterProtocol, filterIp]);

  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 32,
    overscan: 20,
  });

  useEffect(() => {
    if (autoScroll && parentRef.current) {
      parentRef.current.scrollTop = parentRef.current.scrollHeight;
    }
  }, [filtered.length, autoScroll]);

  const protocolStats = useMemo(() => {
    const counts: Record<string, number> = {};
    trafficPackets.forEach(p => { counts[p.protocol] = (counts[p.protocol] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({
      name, value, fill: PROTOCOL_COLORS[name] || '#475569',
    }));
  }, [trafficPackets]);

  const bandwidthData = useMemo(() => {
    const now = Date.now();
    const buckets: number[] = new Array(10).fill(0);
    trafficPackets.forEach(p => {
      const ageSeconds = (now - p.timestamp) / 1000;
      const bucketIdx = Math.floor(ageSeconds);
      if (bucketIdx >= 0 && bucketIdx < 10) {
        buckets[bucketIdx] += p.size;
      }
    });
    return buckets.map((bytes, i) => ({
      name: `${i + 1}s ago`,
      bytes: Math.round(bytes / 1024),
    })).reverse();
  }, [trafficPackets]);

  const handleExport = useCallback(() => {
    const header = 'Timestamp,Source IP,Source Port,Dest IP,Dest Port,Protocol,Size,TTL,Info,Dropped,Blocked';
    const rows = trafficPackets.map(p =>
      `${new Date(p.timestamp).toISOString()},${p.sourceIp},${p.sourcePort},${p.destIp},${p.destPort},${p.protocol},${p.size},${p.ttl},"${p.info}",${p.dropped ?? false},${p.blocked ?? false}`
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `traffic-capture-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [trafficPackets]);

  const blockedCount = useMemo(() => trafficPackets.filter(p => p.blocked).length, [trafficPackets]);
  const droppedCount = useMemo(() => trafficPackets.filter(p => p.dropped).length, [trafficPackets]);

  if (!network || network.devices.length < 2) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <ArrowUpDown size={48} className="text-slate-700 mx-auto" />
          <p className="text-slate-500 text-sm">Trafik simülasyonu için en az 2 çevrimiçi cihaz gerekli.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-3 border-b border-slate-800/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-2.5 h-2.5 rounded-full ${isTrafficRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
          <span className="text-sm font-bold text-white">Canlı Trafik</span>
          <span className="text-xs text-slate-500">{trafficPackets.length} paket</span>
          {blockedCount > 0 && <span className="text-[10px] text-red-400 bg-red-500/10 px-2 py-0.5 rounded">{blockedCount} engellendi</span>}
          {droppedCount > 0 && <span className="text-[10px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">{droppedCount} kayıp</span>}
        </div>
        <div className="flex items-center gap-2">
          {/* Traffic Profile */}
          <div className="flex items-center gap-1.5">
            <Radio size={12} className="text-slate-500" />
            <select value={trafficProfile} onChange={e => setTrafficProfile(e.target.value as TrafficProfile)}
              className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white focus:outline-none appearance-none">
              {TRAFFIC_PROFILES.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          {!isTrafficRunning ? (
            <motion.button whileTap={{ scale: 0.95 }} onClick={startTraffic}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-lg text-xs font-medium transition-all">
              <Play size={14} /> Başlat
            </motion.button>
          ) : (
            <motion.button whileTap={{ scale: 0.95 }} onClick={stopTraffic}
              className="flex items-center gap-1.5 px-4 py-2 bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-600/30 rounded-lg text-xs font-medium transition-all">
              <Square size={14} /> Durdur
            </motion.button>
          )}
          <button onClick={clearTraffic}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-700/30 hover:bg-slate-700/50 text-slate-400 border border-slate-600/30 rounded-lg text-xs transition-all">
            <Trash2 size={14} /> Temizle
          </button>
          {trafficPackets.length > 0 && (
            <button onClick={handleExport}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-700/30 hover:bg-slate-700/50 text-slate-400 border border-slate-600/30 rounded-lg text-xs transition-all"
              title="CSV olarak dışa aktar">
              <Download size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Profile Description */}
      <div className="px-6 py-1.5 border-b border-slate-800/30 bg-slate-900/30">
        <p className="text-[10px] text-slate-500">{TRAFFIC_PROFILES.find(p => p.id === trafficProfile)?.desc}</p>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-2 gap-4 px-6 py-4 border-b border-slate-800/50">
        <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 p-4">
          <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Bant Genişliği (KB/s)</h4>
          <div className="h-32">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bandwidthData} barSize={16}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#475569" fontSize={9} />
                <YAxis stroke="#475569" fontSize={9} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="bytes" radius={[4, 4, 0, 0]}>
                  {bandwidthData.map((_, i) => (
                    <Cell key={i} fill={i === bandwidthData.length - 1 ? '#06b6d4' : '#1e3a5f'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 p-4">
          <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Protokol Dağılımı</h4>
          <div className="h-32">
            {protocolStats.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={protocolStats} cx="50%" cy="50%" innerRadius={25} outerRadius={50} paddingAngle={3} dataKey="value" stroke="none"
                    label={({ name, percent }: any) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                  >
                    {protocolStats.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-600 text-xs">Veri bekleniyor...</div>
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="px-6 py-2 border-b border-slate-800/50 flex items-center gap-3">
        <Filter size={14} className="text-slate-500" />
        <select value={filterProtocol} onChange={e => setFilterProtocol(e.target.value)}
          className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none appearance-none">
          <option value="">Tüm Protokoller</option>
          {['TCP', 'UDP', 'HTTP', 'HTTPS', 'DNS', 'ICMP', 'ARP', 'SSH'].map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <input value={filterIp} onChange={e => setFilterIp(e.target.value)} placeholder="IP filtrele..."
          className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-cyan-500/50 w-40" />
        <span className="text-[10px] text-slate-600">{filtered.length} sonuç</span>
        <label className="flex items-center gap-1.5 text-[11px] text-slate-500 ml-auto cursor-pointer">
          <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)}
            className="rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5" />
          Otomatik kaydır
        </label>
      </div>

      {/* Virtualized Packet Table */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {/* Table Header */}
        <div className="bg-slate-900/95 border-b border-slate-800/50 z-10">
          <div className="flex text-[10px] text-slate-500 uppercase tracking-wider">
            <div className="px-4 py-2 font-medium w-[100px]">Zaman</div>
            <div className="px-4 py-2 font-medium w-[180px]">Kaynak</div>
            <div className="px-4 py-2 font-medium w-[180px]">Hedef</div>
            <div className="px-4 py-2 font-medium w-[80px]">Protokol</div>
            <div className="px-4 py-2 font-medium w-[70px] text-right">Boyut</div>
            <div className="px-4 py-2 font-medium flex-1">Bilgi</div>
          </div>
        </div>
        {/* Virtualized Body */}
        <div ref={parentRef} className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
          <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const pkt = filtered[virtualRow.index];
              if (!pkt) return null;
              return (
                <div
                  key={virtualRow.key}
                  style={{
                    position: 'absolute', top: 0, left: 0, width: '100%',
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className={`flex text-xs border-b border-slate-800/30 hover:bg-slate-800/30 transition-colors ${pkt.blocked ? 'bg-red-950/20' : pkt.dropped ? 'bg-amber-950/10' : ''}`}
                >
                  <div className="px-4 py-1.5 text-slate-500 font-mono w-[100px] truncate">
                    {new Date(pkt.timestamp).toLocaleTimeString('tr-TR', { hour12: false })}
                  </div>
                  <div className="px-4 py-1.5 text-white font-mono w-[180px] truncate">{pkt.sourceIp}:{pkt.sourcePort}</div>
                  <div className="px-4 py-1.5 text-white font-mono w-[180px] truncate">{pkt.destIp}:{pkt.destPort}</div>
                  <div className="px-4 py-1.5 w-[80px]">
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{
                      color: PROTOCOL_COLORS[pkt.protocol] || '#94a3b8',
                      backgroundColor: `${PROTOCOL_COLORS[pkt.protocol] || '#94a3b8'}15`,
                    }}>
                      {pkt.protocol}
                    </span>
                  </div>
                  <div className="px-4 py-1.5 text-right text-slate-400 font-mono w-[70px]">{pkt.size}B</div>
                  <div className="px-4 py-1.5 text-slate-400 truncate flex-1">{pkt.info}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TrafficSimulator;
