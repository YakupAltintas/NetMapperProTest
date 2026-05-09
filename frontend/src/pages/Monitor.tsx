import React, { useState, useEffect, useRef } from 'react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { Activity, Radio, ArrowRight, Pause, Play, Trash2, Wifi } from 'lucide-react';
import { motion } from 'framer-motion';
import { API_ENDPOINTS } from '../config';
import Breadcrumb from '../components/ui/Breadcrumb';
import EmptyState from '../components/ui/EmptyState';
import { useAnimatedCounter } from '../hooks/useAnimatedCounter';

interface LogEntry {
    proto: string;
    src: string;
    dst: string;
    timestamp: string;
}

interface TrafficData {
    time: string;
    packets: number;
}

interface MonitorStats {
    packetCount: number;
    arpCount: number;
    ipCount: number;
    broadcastCount: number;
}

const Monitor: React.FC = () => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [trafficData, setTrafficData] = useState<TrafficData[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [stats, setStats] = useState<MonitorStats>({
    packetCount: 0, arpCount: 0, ipCount: 0, broadcastCount: 0
  });

  const wsRef = useRef<WebSocket | null>(null);
  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const packetCounterRef = useRef(0);

  const scrollToBottom = () => {
    if (!isPaused) {
      logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  useEffect(() => { scrollToBottom(); }, [logs]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (isPaused) return;
      const now = new Date();
      const timeLabel = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

      setTrafficData(prev => {
        const newData = [...prev, { time: timeLabel, packets: packetCounterRef.current }];
        if (newData.length > 20) newData.shift();
        return newData;
      });
      packetCounterRef.current = 0;
    }, 1000);
    return () => clearInterval(interval);
  }, [isPaused]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    wsRef.current = new WebSocket(`${API_ENDPOINTS.TRAFFIC_WS}?token=${token}`);

    wsRef.current.onopen = () => setIsConnected(true);

    wsRef.current.onmessage = (event) => {
      if (isPaused) return;
      try {
        const packet = JSON.parse(event.data);
        packetCounterRef.current += 1;

        setStats(prev => ({
          ...prev,
          packetCount: prev.packetCount + 1,
          arpCount: packet.proto === 'ARP' ? prev.arpCount + 1 : prev.arpCount,
          ipCount: packet.proto === 'IP' ? prev.ipCount + 1 : prev.ipCount,
          broadcastCount: packet.dst === 'broadcast' ? prev.broadcastCount + 1 : prev.broadcastCount
        }));

        setLogs(prev => {
          const newLogs = [...prev, { ...packet, timestamp: new Date().toLocaleTimeString() }];
          if (newLogs.length > 100) newLogs.shift();
          return newLogs;
        });
      } catch (e) { console.error("WebSocket veri hatası:", e); }
    };

    wsRef.current.onclose = () => setIsConnected(false);
    wsRef.current.onerror = () => setIsConnected(false);

    return () => { if (wsRef.current) wsRef.current.close(); };
  }, [isPaused]);

  const clearLogs = () => {
    setLogs([]);
    setTrafficData([]);
    setStats({ packetCount: 0, arpCount: 0, ipCount: 0, broadcastCount: 0 });
  };

  const animatedPacketCount = useAnimatedCounter(stats.packetCount);
  const animatedArpCount = useAnimatedCounter(stats.arpCount);
  const animatedIpCount = useAnimatedCounter(stats.ipCount);
  const animatedBroadcastCount = useAnimatedCounter(stats.broadcastCount);

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-lg px-3 py-2 shadow-xl">
        <p className="text-sm font-semibold text-cyan-400">{payload[0].value} paket/sn</p>
      </div>
    );
  };

  return (
    <div className="p-8 h-screen flex flex-col gap-5 overflow-hidden">
      <div className="flex-shrink-0">
        <Breadcrumb items={[{ label: 'Canlı İzleme' }]} />

        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-white flex items-center gap-3">
              <Radio className={`${isConnected ? 'text-red-500 animate-pulse' : 'text-slate-600'}`} size={24} />
              Canlı Ağ Trafiği
            </h2>
            <div className="flex items-center gap-3 mt-1">
              <p className="text-slate-400 text-sm">Anlık paket analizi ve protokol dağılımı</p>
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                isConnected
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                  : 'bg-red-500/15 text-red-400 border border-red-500/20'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`} />
                {isConnected ? 'Bağlı' : 'Bağlantı Yok'}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setIsPaused(!isPaused)}
              className={`px-4 py-2.5 rounded-xl flex items-center gap-2 font-semibold text-sm border transition-all duration-200 active:scale-95 ${
                isPaused
                  ? "bg-amber-600/15 text-amber-400 border-amber-600/30 hover:bg-amber-600/25"
                  : "bg-red-600/15 text-red-400 border-red-600/30 hover:bg-red-600/25"
              }`}
            >
              {isPaused ? <><Play size={16} /> Devam Et</> : <><Pause size={16} /> Duraklat</>}
            </button>
            <button
              onClick={clearLogs}
              className="p-2.5 bg-slate-800/60 text-slate-400 rounded-xl border border-slate-700/50 hover:text-white hover:bg-slate-700/60 transition-all active:scale-95"
              title="Temizle"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 flex-shrink-0">
        {[
          { label: 'Toplam Paket', value: animatedPacketCount, color: 'text-white', border: 'border-slate-700/50' },
          { label: 'ARP İstekleri', value: animatedArpCount, color: 'text-amber-400', border: 'border-amber-500/20' },
          { label: 'IP Trafiği', value: animatedIpCount, color: 'text-blue-400', border: 'border-blue-500/20' },
          { label: 'Broadcast', value: animatedBroadcastCount, color: 'text-purple-400', border: 'border-purple-500/20' },
        ].map((card) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`bg-slate-800/60 backdrop-blur-sm p-4 rounded-xl border ${card.border} hover:-translate-y-0.5 transition-transform duration-200`}
          >
            <h4 className="text-slate-400 text-xs uppercase tracking-wider font-medium">{card.label}</h4>
            <p className={`text-2xl font-mono font-bold mt-1 ${card.color} tabular-nums`}>{card.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-5 min-h-0">
        <div className="lg:col-span-2 bg-slate-800/60 backdrop-blur-sm rounded-xl border border-slate-700/50 p-4 flex flex-col">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2 text-sm">
            <Activity size={16} className="text-cyan-400" /> Trafik Yoğunluğu (Paket/Sn)
          </h3>
          <div className="flex-1 min-h-0">
            {trafficData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trafficData}>
                  <defs>
                    <linearGradient id="colorPakets" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="packets" stroke="#06b6d4" strokeWidth={2} fillOpacity={1} fill="url(#colorPakets)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  icon={Wifi}
                  title="Trafik Verisi Bekleniyor"
                  description="WebSocket bağlantısı kurulduğunda trafik verileri burada görünecek."
                />
              </div>
            )}
          </div>
        </div>

        <div className="bg-slate-900/60 backdrop-blur-sm rounded-xl border border-slate-800/50 flex flex-col overflow-hidden">
          <div className="p-3 bg-slate-800/40 border-b border-slate-700/50 text-xs font-mono text-slate-400 uppercase tracking-wider flex items-center justify-between">
            <span>Canlı Paket Akışı</span>
            <span className="text-slate-500">{logs.length} kayıt</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5 font-mono text-xs scrollbar-thin">
            {logs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-500 text-sm">
                Paket bekleniyor...
              </div>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 p-2 hover:bg-slate-800/50 rounded-lg border-l-2 border-transparent hover:border-cyan-500 transition-all duration-150"
                >
                  <span className="text-slate-600 select-none w-16 text-right flex-shrink-0">{log.timestamp}</span>
                  <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                    log.proto === 'ARP'
                      ? 'bg-amber-900/30 text-amber-400'
                      : 'bg-blue-900/30 text-blue-400'
                  }`}>
                    {log.proto}
                  </span>
                  <span className="text-slate-300 truncate">{log.src}</span>
                  <ArrowRight size={10} className="text-slate-600 flex-shrink-0" />
                  <span className={`truncate ${log.dst === 'broadcast' ? 'text-purple-400 italic' : 'text-slate-300'}`}>
                    {log.dst}
                  </span>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Monitor;
