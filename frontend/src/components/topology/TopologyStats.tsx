import React from 'react';
import { motion } from 'framer-motion';
import { Wifi, WifiOff, GitBranch, Server, Activity } from 'lucide-react';

interface TopologyStatsProps {
  totalDevices: number;
  onlineCount: number;
  offlineCount: number;
  edgeCount: number;
  backboneCount: number;
}

const TopologyStats: React.FC<TopologyStatsProps> = ({
  totalDevices,
  onlineCount,
  offlineCount,
  edgeCount,
  backboneCount,
}) => {
  const onlinePercent = totalDevices > 0 ? Math.round((onlineCount / totalDevices) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.3, duration: 0.4 }}
      className="absolute bottom-4 right-4 z-20"
    >
      <div className="bg-slate-900/85 backdrop-blur-xl border border-slate-700/60 rounded-2xl shadow-2xl p-3.5 min-w-[200px]">
        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-800/60">
          <Activity size={13} className="text-cyan-400" />
          <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Network</span>
          {onlinePercent > 0 && (
            <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
              onlinePercent >= 80 ? 'bg-emerald-500/15 text-emerald-400' :
              onlinePercent >= 50 ? 'bg-yellow-500/15 text-yellow-400' :
              'bg-red-500/15 text-red-400'
            }`}>
              {onlinePercent}%
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server size={12} className="text-slate-500" />
              <span className="text-[10px] text-slate-400">Toplam Cihaz</span>
            </div>
            <span className="text-[11px] font-bold text-slate-200">{totalDevices}</span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wifi size={12} className="text-emerald-400" />
              <span className="text-[10px] text-slate-400">Online</span>
            </div>
            <span className="text-[11px] font-bold text-emerald-400">{onlineCount}</span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <WifiOff size={12} className="text-red-400" />
              <span className="text-[10px] text-slate-400">Offline</span>
            </div>
            <span className="text-[11px] font-bold text-red-400">{offlineCount}</span>
          </div>

          <div className="h-px bg-slate-800/60 my-1" />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch size={12} className="text-cyan-400" />
              <span className="text-[10px] text-slate-400">Bağlantılar</span>
            </div>
            <span className="text-[11px] font-bold text-slate-200">{edgeCount}</span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch size={12} className="text-indigo-400" />
              <span className="text-[10px] text-slate-400">Backbone</span>
            </div>
            <span className="text-[11px] font-bold text-indigo-400">{backboneCount}</span>
          </div>

          {totalDevices > 0 && (
            <>
              <div className="h-px bg-slate-800/60 my-1" />
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-700"
                    style={{ width: `${onlinePercent}%` }}
                  />
                </div>
                <span className="text-[9px] text-slate-500 w-8 text-right">{onlinePercent}%</span>
              </div>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default TopologyStats;
