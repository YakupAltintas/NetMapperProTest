import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import {
  Router, ServerCog, Shield, Wifi, Server, Database,
  HardDrive, Printer, Video, Smartphone, Laptop, Monitor
} from 'lucide-react';

const legendItems = [
  { label: 'Router / Gateway', icon: Router, color: 'text-orange-400', bg: 'bg-orange-500/10', ring: 'ring-orange-500/20' },
  { label: 'Switch', icon: ServerCog, color: 'text-indigo-400', bg: 'bg-indigo-500/10', ring: 'ring-indigo-500/20' },
  { label: 'Firewall', icon: Shield, color: 'text-red-400', bg: 'bg-red-500/10', ring: 'ring-red-500/20' },
  { label: 'Access Point', icon: Wifi, color: 'text-sky-400', bg: 'bg-sky-500/10', ring: 'ring-sky-500/20' },
  { label: 'Server', icon: Server, color: 'text-blue-400', bg: 'bg-blue-500/10', ring: 'ring-blue-500/20' },
  { label: 'Database', icon: Database, color: 'text-yellow-400', bg: 'bg-yellow-500/10', ring: 'ring-yellow-500/20' },
  { label: 'Storage / NAS', icon: HardDrive, color: 'text-purple-400', bg: 'bg-purple-500/10', ring: 'ring-purple-500/20' },
  { label: 'Printer', icon: Printer, color: 'text-gray-400', bg: 'bg-gray-500/10', ring: 'ring-gray-500/20' },
  { label: 'IP Camera', icon: Video, color: 'text-pink-400', bg: 'bg-pink-500/10', ring: 'ring-pink-500/20' },
  { label: 'Mobile', icon: Smartphone, color: 'text-green-400', bg: 'bg-green-500/10', ring: 'ring-green-500/20' },
  { label: 'Laptop', icon: Laptop, color: 'text-cyan-300', bg: 'bg-cyan-500/10', ring: 'ring-cyan-500/20' },
  { label: 'Desktop / PC', icon: Monitor, color: 'text-cyan-400', bg: 'bg-cyan-500/10', ring: 'ring-cyan-500/20' },
];

const edgeLegend = [
  { label: 'Backbone Link', color: '#6366f1', glow: true },
  { label: 'Access Link', color: '#06b6d4', glow: false },
];

const TopologyLegend: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="absolute bottom-4 left-4 z-20">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/80 backdrop-blur-md border border-slate-700/60 text-slate-300 hover:text-white hover:border-slate-600 transition-all shadow-lg text-xs font-medium"
      >
        <Layers size={14} className="text-cyan-400" />
        <span>Legend</span>
        {isOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute bottom-12 left-0 w-64 bg-slate-900/90 backdrop-blur-xl border border-slate-700/60 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="p-3 border-b border-slate-800/60">
              <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Cihaz Tipleri</h4>
            </div>
            <div className="p-2 grid grid-cols-2 gap-1 max-h-52 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
              {legendItems.map((item) => (
                <div key={item.label} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-800/50 transition-colors">
                  <div className={`w-6 h-6 rounded-md ${item.bg} ring-1 ${item.ring} flex items-center justify-center flex-shrink-0`}>
                    <item.icon size={12} className={item.color} />
                  </div>
                  <span className="text-[9px] text-slate-400 leading-tight">{item.label}</span>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-slate-800/60 space-y-1.5">
              <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-2">Bağlantılar</h4>
              {edgeLegend.map((item) => (
                <div key={item.label} className="flex items-center gap-2.5">
                  <div className="w-8 h-[3px] rounded-full" style={{
                    backgroundColor: item.color,
                    boxShadow: item.glow ? `0 0 8px ${item.color}` : 'none',
                  }} />
                  <span className="text-[10px] text-slate-400">{item.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-2.5 mt-1">
                <div className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
                </div>
                <span className="text-[10px] text-slate-400">Online</span>
                <div className="flex items-center gap-1 ml-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
                </div>
                <span className="text-[10px] text-slate-400">Offline</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TopologyLegend;
