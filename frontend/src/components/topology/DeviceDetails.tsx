import React, { useState } from 'react';
import {
  X, Hash, Cpu, Globe, Activity, GitBranch, FileSearch,
  RefreshCw, Clock, MapPin, User, ChevronRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { determineDeviceType } from '../../utils/deviceHelpers';
import { formatUptime, formatDescription } from '../../utils/formatters';
import { Device } from '../../types/network';

interface DeviceDetailsProps {
  selectedNode: Device;
  selectedNodeDetails: any;
  loadingDetails: boolean;
  onClose: () => void;
  onRefresh?: () => void;
  getIcon?: (type: string) => React.ReactNode;
}

const CircularGauge: React.FC<{ value: number; label: string; color: string }> = ({ value, label, color }) => {
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const colorMap: Record<string, string> = {
    cyan: '#06b6d4',
    emerald: '#10b981',
    amber: '#f59e0b',
    red: '#ef4444',
  };
  const strokeColor = colorMap[color] || colorMap.cyan;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative w-16 h-16">
        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
          <circle cx="32" cy="32" r={radius} fill="none" stroke="#1e293b" strokeWidth="5" />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.8s ease-out', filter: `drop-shadow(0 0 4px ${strokeColor}50)` }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xs font-bold text-white">{value.toFixed(0)}%</span>
        </div>
      </div>
      <span className="text-[10px] text-slate-500 font-medium">{label}</span>
    </div>
  );
};

const DeviceDetails: React.FC<DeviceDetailsProps> = ({
  selectedNode,
  selectedNodeDetails,
  loadingDetails,
  onClose,
  onRefresh,
  getIcon,
}) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'info' | 'snmp'>('info');

  if (!selectedNode) return null;

  const deviceType = determineDeviceType(selectedNode);
  const isCoreDevice = (() => {
    const t = (deviceType || '').toLowerCase();
    return t.includes('switch') || t.includes('router') || t.includes('gateway') || t.includes('firewall');
  })();

  const hasPerfData = selectedNodeDetails && (typeof selectedNodeDetails.cpu_usage === 'number' || typeof selectedNodeDetails.memory_usage === 'number');
  const tabs = [
    { id: 'info' as const, label: 'Bilgi' },
    { id: 'snmp' as const, label: 'SNMP' },
  ];

  return (
    <motion.div
      initial={{ x: 340, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 340, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="absolute top-0 right-0 h-full w-[340px] bg-slate-950/90 backdrop-blur-2xl border-l border-slate-800/60 shadow-2xl z-30 flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 pt-5 pb-4 border-b border-slate-800/50">
        <div className="flex justify-between items-start mb-4">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider">Cihaz Detayı</h2>
          <div className="flex items-center gap-1.5">
            {onRefresh && (
              <button
                onClick={onRefresh}
                className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-400 hover:bg-slate-800/50 transition-colors"
                title="Yenile"
              >
                <RefreshCw size={14} />
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800/50 transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Device card */}
        <div className="flex flex-col items-center py-4 bg-gradient-to-b from-slate-900/80 to-slate-900/40 rounded-2xl border border-slate-800/50">
          <div className={`p-3.5 rounded-2xl mb-3 ring-1 ${
            isCoreDevice
              ? 'bg-gradient-to-br from-indigo-500/20 to-cyan-500/10 ring-indigo-500/20 text-cyan-300'
              : 'bg-slate-800/60 ring-slate-700/40 text-cyan-400'
          }`}>
            {getIcon && getIcon(deviceType)}
          </div>
          <h3 className="text-base font-bold text-white">{selectedNode.hostname || 'İsimsiz Cihaz'}</h3>
          <p className="text-slate-500 font-mono text-xs mt-0.5">{selectedNode.ip}</p>

          <div className="flex flex-wrap gap-2 mt-3 justify-center">
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold flex items-center gap-1.5 ${
              selectedNode.is_online
                ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20'
                : 'bg-red-500/10 text-red-400 ring-1 ring-red-500/20'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${selectedNode.is_online ? 'bg-emerald-400' : 'bg-red-500'}`} />
              {selectedNode.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}
            </span>

            {!loadingDetails && selectedNodeDetails && typeof selectedNodeDetails.health_score === 'number' && (
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ring-1 ${
                selectedNodeDetails.health_score < 50
                  ? 'bg-red-500/10 text-red-300 ring-red-500/20'
                  : selectedNodeDetails.health_score < 80
                  ? 'bg-yellow-500/10 text-yellow-200 ring-yellow-500/20'
                  : 'bg-emerald-500/10 text-emerald-200 ring-emerald-500/20'
              }`}>
                Health {selectedNodeDetails.health_score}
              </span>
            )}
          </div>

          {/* Performance Gauges */}
          {hasPerfData && (
            <div className="flex gap-6 mt-5 pt-4 border-t border-slate-800/40 w-full justify-center">
              {typeof selectedNodeDetails.cpu_usage === 'number' && (
                <CircularGauge
                  value={selectedNodeDetails.cpu_usage}
                  label="CPU"
                  color={selectedNodeDetails.cpu_usage > 80 ? 'red' : selectedNodeDetails.cpu_usage > 60 ? 'amber' : 'cyan'}
                />
              )}
              {typeof selectedNodeDetails.memory_usage === 'number' && (
                <CircularGauge
                  value={selectedNodeDetails.memory_usage}
                  label="RAM"
                  color={selectedNodeDetails.memory_usage > 80 ? 'red' : selectedNodeDetails.memory_usage > 60 ? 'amber' : 'emerald'}
                />
              )}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex gap-2 mt-3">
          <button
            onClick={() => navigate(`/topology/${selectedNode.id}/connected`)}
            className="flex-1 flex items-center justify-center gap-1.5 text-[10px] font-medium px-2.5 py-2 rounded-xl border border-cyan-500/30 bg-cyan-500/5 text-cyan-300 hover:bg-cyan-500/10 hover:border-cyan-400/50 transition-all"
          >
            <GitBranch size={12} />
            Bağlı Cihazlar
          </button>
          <button
            onClick={() => navigate(
              `/logs/${selectedNode.id}?device_ip=${encodeURIComponent(selectedNode.ip)}&hostname=${encodeURIComponent(selectedNode.hostname || '')}`,
              { state: { fromTopology: true } },
            )}
            className="flex-1 flex items-center justify-center gap-1.5 text-[10px] font-medium px-2.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-200 hover:bg-amber-500/10 hover:border-amber-400/50 transition-all"
          >
            <FileSearch size={12} />
            Logları Gör
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex px-5 pt-3 gap-1 border-b border-slate-800/40">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative px-4 py-2 text-xs font-medium rounded-t-lg transition-colors ${
              activeTab === tab.id ? 'text-white' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {tab.label}
            {activeTab === tab.id && (
              <motion.div
                layoutId="detail-tab-indicator"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400 rounded-full"
              />
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 scrollbar-thin scrollbar-thumb-slate-800">
        {activeTab === 'info' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {/* Basic Info */}
            <div>
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 block">Temel Bilgiler</label>
              <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 divide-y divide-slate-800/40 overflow-hidden">
                <InfoRow icon={<Hash size={13} />} label="MAC" value={selectedNode.mac || '-'} mono />
                <InfoRow icon={<Cpu size={13} />} label="Üretici" value={selectedNode.vendor || '-'} />
                <InfoRow icon={<Globe size={13} />} label="OS Ailesi" value={selectedNode.os_family || '-'} />
                {selectedNode.last_seen && (
                  <InfoRow
                    icon={<Clock size={13} />}
                    label="Son Görülme"
                    value={new Date(selectedNode.last_seen).toLocaleString()}
                    small
                  />
                )}
              </div>
            </div>

            {/* Ports */}
            {/* @ts-ignore */}
            {selectedNode.ports && selectedNode.ports.length > 0 && (
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 block">Açık Portlar</label>
                <div className="flex flex-wrap gap-1.5">
                  {/* @ts-ignore */}
                  {selectedNode.ports.map((port: number) => (
                    <span key={port} className="bg-slate-900/80 text-cyan-400 px-2 py-0.5 rounded-lg text-[10px] font-mono ring-1 ring-slate-800/60">
                      {port}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Navigate to detail page */}
            <button
              onClick={() => navigate(`/devices/${selectedNode.id}`)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-800/50 text-slate-300 hover:text-white hover:bg-slate-800/50 hover:border-slate-700 transition-all group"
            >
              <span className="text-xs font-medium">Detay Sayfasına Git</span>
              <ChevronRight size={14} className="text-slate-600 group-hover:text-cyan-400 transition-colors" />
            </button>
          </motion.div>
        )}

        {activeTab === 'snmp' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            {loadingDetails ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-8 h-8 rounded-full border-2 border-slate-700 border-t-cyan-400 animate-spin" />
                <span className="text-xs text-slate-500">Canlı veriler getiriliyor...</span>
              </div>
            ) : selectedNodeDetails ? (
              <>
                {/* Uptime */}
                {selectedNodeDetails.uptime && (
                  <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 p-3.5">
                    <div className="flex items-center gap-2 mb-1.5">
                      <Clock size={13} className="text-cyan-400" />
                      <span className="text-xs font-semibold text-slate-300">Çalışma Süresi</span>
                    </div>
                    <span className="text-sm text-cyan-300 font-medium">
                      {formatUptime(selectedNodeDetails.uptime)}
                    </span>
                  </div>
                )}

                {/* Contact & Location */}
                <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 divide-y divide-slate-800/40 overflow-hidden">
                  <InfoRow icon={<User size={13} />} label="Yönetici" value={selectedNodeDetails.contact || '-'} />
                  <InfoRow icon={<MapPin size={13} />} label="Konum" value={selectedNodeDetails.location || '-'} />
                </div>

                {/* System Description */}
                {selectedNodeDetails.description && (
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 block">Sistem Açıklaması</label>
                    <div className="bg-slate-900/50 rounded-xl border border-slate-800/50 p-3 overflow-x-auto">
                      <pre className="text-[10px] text-slate-400 font-mono whitespace-pre-wrap leading-relaxed">
                        {formatDescription(selectedNodeDetails.description)}
                      </pre>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Activity size={24} className="text-slate-700" />
                <span className="text-xs text-slate-600">SNMP verisi mevcut değil</span>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};

const InfoRow: React.FC<{ icon: React.ReactNode; label: string; value: string; mono?: boolean; small?: boolean }> = ({
  icon,
  label,
  value,
  mono = false,
  small = false,
}) => (
  <div className="px-3.5 py-2.5 flex justify-between items-center gap-2">
    <div className="flex items-center gap-2 text-slate-500 flex-shrink-0">
      {icon}
      <span className="text-[11px]">{label}</span>
    </div>
    <span className={`text-slate-200 truncate max-w-[170px] text-right ${mono ? 'font-mono' : ''} ${small ? 'text-[10px]' : 'text-[11px]'}`} title={value}>
      {value}
    </span>
  </div>
);

export default DeviceDetails;
