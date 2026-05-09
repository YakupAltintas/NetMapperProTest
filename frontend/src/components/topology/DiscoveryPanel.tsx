import React, { useState, useEffect, useRef } from 'react';
import {
  Terminal, Maximize2, Minimize2, X, CheckCircle2, AlertCircle, ShieldQuestion,
  Activity, Zap, Send, Lock, Globe, Building2, Network, ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDiscovery } from '../../context/DiscoveryContext';
import axios from 'axios';
import { API_ENDPOINTS } from '../../config';
import { ScopeSite, ScopePayload } from '../../types/discovery';

interface DiscoveryPanelProps {
  showPanel: boolean;
  onClose: () => void;
  isMinimized: boolean;
  setIsMinimized: (minimized: boolean) => void;
}

interface TerminalInput {
  ip: string;
  connectionType: string;
  version: string;
  community: string;
  username: string;
  auth_key: string;
  priv_key: string;
}

const DiscoveryPanel: React.FC<DiscoveryPanelProps> = ({
  showPanel,
  onClose,
  isMinimized,
  setIsMinimized,
}) => {
  const {
    isDiscovering,
    discoveryStatus,
    unknownDevice,
    unknownDevicesList,
    logs: terminalLogs,
    startDiscovery,
    stopDiscovery,
    resumeDiscovery,
    validateCredential,
    resolveDevice,
    addLog,
    setUnknownDevice,
    isScannerRunning,
    setIsScannerRunning,
  } = useDiscovery();

  const [terminalStep, setTerminalStep] = useState<string>('INIT');
  const [currentTargetIp, setCurrentTargetIp] = useState<string>('');
  const [terminalInput, setTerminalInput] = useState<TerminalInput>({
    ip: '',
    connectionType: 'SNMP',
    version: '0',
    community: '',
    username: '',
    auth_key: '',
    priv_key: '',
  });

  const [scannerSubnet, setScannerSubnet] = useState<string>('192.168.1.0/24');
  const [scannerLoading, setScannerLoading] = useState<boolean>(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Scope selection state
  const [scopeTree, setScopeTree] = useState<ScopeSite[]>([]);
  const [scanScope, setScanScope] = useState<'organization' | 'site' | 'segment'>('organization');
  const [selectedSiteId, setSelectedSiteId] = useState<number | undefined>();
  const [selectedSegmentId, setSelectedSegmentId] = useState<number | undefined>();

  useEffect(() => {
    const fetchScopeTree = async () => {
      try {
        const res = await axios.get(`${API_ENDPOINTS.DISCOVERY}/scope-tree`);
        setScopeTree(res.data.sites || []);
      } catch { /* no scope data available */ }
    };
    fetchScopeTree();
  }, []);

  const handleScopeChange = (scope: 'organization' | 'site' | 'segment') => {
    setScanScope(scope);
    if (scope === 'organization') {
      setSelectedSiteId(undefined);
      setSelectedSegmentId(undefined);
    } else if (scope === 'site') {
      setSelectedSegmentId(undefined);
    }
  };

  const handleSegmentSelect = (segId: number) => {
    setSelectedSegmentId(segId);
    setScanScope('segment');
    const site = scopeTree.find(s => s.segments.some(seg => seg.id === segId));
    if (site) setSelectedSiteId(site.id);
    const seg = site?.segments.find(s => s.id === segId);
    if (seg?.network_range) {
      setTerminalInput(prev => ({ ...prev, ip: seg.network_range! }));
    }
  };

  const currentScope: ScopePayload = {
    scan_scope: scanScope,
    site_id: selectedSiteId,
    segment_id: selectedSegmentId,
  };

  useEffect(() => {
    if (discoveryStatus === 'running' && terminalStep === 'INIT') {
      setTerminalStep('LOGS');
    }
  }, [discoveryStatus]);

  useEffect(() => {
    if (unknownDevice) {
      setCurrentTargetIp(unknownDevice);
      setTerminalStep('CREDS');
      setTerminalInput((prev) => ({ ...prev, ip: unknownDevice, community: 'public', username: '', auth_key: '' }));
    }
  }, [unknownDevice]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalLogs]);

  const handleTerminalStart = async () => {
    if (!terminalInput.ip) {
      addLog('Hata: Lütfen geçerli bir IP adresi girin', 'error');
      return;
    }
    setTerminalStep('CREDS');
    setCurrentTargetIp(terminalInput.ip);
  };

  const handleSubnetScan = async () => {
    const trimmed = (scannerSubnet || '').trim();
    if (!trimmed) {
      addLog('Hata: Lütfen geçerli bir IP veya subnet girin', 'error');
      return;
    }
    setScannerLoading(true);
    setIsScannerRunning(true);
    try {
      await axios.post(API_ENDPOINTS.SCAN, { subnet: trimmed });
      const isNetwork = trimmed.includes('/');
      addLog(
        isNetwork ? `Ağ Taraması başlatıldı: ${trimmed}` : `Tekil cihaz taraması başlatıldı: ${trimmed}`,
        'success',
      );
      setTimeout(() => setIsScannerRunning(false), isNetwork ? 15000 : 5000);
    } catch (e: any) {
      setIsScannerRunning(false);
      addLog('Tarama Hatası: ' + (e?.message || 'Bilinmeyen hata'), 'error');
    } finally {
      setScannerLoading(false);
    }
  };

  const handleTerminalValidate = async () => {
    const isUnknown = unknownDevicesList.includes(currentTargetIp);
    const password = terminalInput.community;
    if (isUnknown) {
      await resolveDevice(currentTargetIp, password, terminalInput.username);
    } else {
      const success = await validateCredential(currentTargetIp, password, terminalInput.username, terminalInput.connectionType);
      if (success) {
        setTerminalStep('LOGS');
        if (!isDiscovering) {
          startDiscovery(currentTargetIp, {
            version: 0,
            community: password,
            username: terminalInput.username,
            auth_key: password,
            priv_key: password,
            connection_type: terminalInput.connectionType,
          }, currentScope);
        }
      }
    }
  };

  if (!showPanel) return null;

  const statusColor =
    discoveryStatus === 'running' ? 'text-emerald-400' :
    discoveryStatus === 'paused' ? 'text-yellow-400' :
    discoveryStatus === 'finished' ? 'text-cyan-400' : 'text-slate-500';

  return (
    <AnimatePresence>
      <div className={`
        fixed z-50 flex flex-col overflow-hidden font-mono transition-all duration-300 ease-in-out
        ${isMinimized
          ? 'bottom-4 right-4 w-80 h-12 rounded-xl shadow-xl border border-slate-700/60 bg-slate-950/95 backdrop-blur-xl'
          : 'absolute inset-0 items-center justify-center bg-black/60 backdrop-blur-sm'
        }
      `}>
        <motion.div
          initial={!isMinimized ? { scale: 0.95, opacity: 0 } : undefined}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2 }}
          className={`
            bg-slate-950/95 backdrop-blur-2xl flex flex-col overflow-hidden
            ${isMinimized ? 'w-full h-full' : 'w-[840px] h-[620px] rounded-2xl shadow-2xl border border-slate-700/50'}
          `}
        >
          {/* Terminal Header */}
          <div className={`bg-slate-900/80 px-4 py-2.5 border-b border-slate-800/60 flex justify-between items-center ${isMinimized ? 'h-full' : ''}`}>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-500/80" />
                <span className="w-3 h-3 rounded-full bg-yellow-500/80" />
                <span className="w-3 h-3 rounded-full bg-green-500/80" />
              </div>
              <div className="flex items-center gap-2 text-slate-400 ml-2">
                <Terminal size={14} className={isDiscovering ? 'text-green-400' : ''} />
                <span className="text-xs font-semibold">NetMapper Discovery</span>
                {isMinimized && isDiscovering && (
                  <span className="ml-2 text-[10px] text-green-400 animate-pulse flex items-center gap-1">
                    <Activity size={10} /> Scanning...
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="text-slate-500 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-slate-800/50"
              >
                {isMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
              </button>
              {!isMinimized && (
                <button onClick={onClose} className="text-slate-500 hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-slate-800/50">
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Terminal Body */}
          {!isMinimized && (
            <div className="flex flex-1 overflow-hidden">
              {/* Left Panel */}
              <div className="flex-1 flex flex-col border-r border-slate-800/50">
                <div className="flex-1 p-5 overflow-y-auto space-y-3 text-sm scrollbar-thin scrollbar-thumb-slate-800">
                  {/* Welcome */}
                  <div className="text-slate-500 space-y-0.5 text-xs">
                    <p className="text-slate-400">NetMapper Pro [Version 2.0.0]</p>
                    <p className="text-emerald-500/80">System initialized. Ready for network topology mapping.</p>
                  </div>

                  {/* Logs */}
                  {terminalLogs.map((log, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.15 }}
                      className="flex gap-2 text-xs"
                    >
                      <span className="text-slate-700 flex-shrink-0">[{log.time}]</span>
                      <span className={`flex items-start gap-1.5 ${
                        log.type === 'error' ? 'text-red-400' :
                        log.type === 'success' ? 'text-emerald-400' :
                        log.type === 'warning' ? 'text-yellow-400' :
                        'text-slate-400'
                      }`}>
                        {log.type === 'success' && <CheckCircle2 size={12} className="flex-shrink-0 mt-0.5" />}
                        {log.type === 'error' && <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />}
                        {log.type === 'warning' && <ShieldQuestion size={12} className="flex-shrink-0 mt-0.5" />}
                        <span className="break-all">{log.msg}</span>
                      </span>
                    </motion.div>
                  ))}

                  {/* Steps */}
                  <div className="mt-3 border-t border-slate-800/40 pt-4">
                    <AnimatePresence mode="wait">
                      {terminalStep === 'INIT' && (
                        <motion.div
                          key="init"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className="space-y-5"
                        >
                          {/* Scope Selector */}
                          {scopeTree.length > 0 && (
                            <div className="space-y-2.5">
                              <label className="text-violet-400 font-bold flex items-center gap-2 text-[11px] uppercase tracking-wider">
                                <Globe size={13} />
                                Tarama Kapsamı
                              </label>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleScopeChange('organization')}
                                  className={`px-3 py-1.5 text-[10px] font-semibold rounded-lg border transition-all ${
                                    scanScope === 'organization'
                                      ? 'bg-violet-500/15 border-violet-500/40 text-violet-300'
                                      : 'bg-slate-900/60 border-slate-700/50 text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  Tüm Kurum
                                </button>
                                <button
                                  onClick={() => handleScopeChange('site')}
                                  className={`px-3 py-1.5 text-[10px] font-semibold rounded-lg border transition-all ${
                                    scanScope === 'site'
                                      ? 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                                      : 'bg-slate-900/60 border-slate-700/50 text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  Alan
                                </button>
                                <button
                                  onClick={() => handleScopeChange('segment')}
                                  className={`px-3 py-1.5 text-[10px] font-semibold rounded-lg border transition-all ${
                                    scanScope === 'segment'
                                      ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
                                      : 'bg-slate-900/60 border-slate-700/50 text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  Segment
                                </button>
                              </div>

                              {scanScope !== 'organization' && (
                                <div className="flex flex-wrap gap-2">
                                  <div className="relative">
                                    <select
                                      value={selectedSiteId ?? ''}
                                      onChange={(e) => {
                                        const v = e.target.value ? Number(e.target.value) : undefined;
                                        setSelectedSiteId(v);
                                        setSelectedSegmentId(undefined);
                                      }}
                                      className="bg-slate-900/80 border border-slate-700/60 rounded-lg text-blue-300 text-[11px] font-semibold py-1.5 pl-7 pr-6 focus:outline-none focus:border-blue-500/50 appearance-none"
                                    >
                                      <option value="">Alan Seçin</option>
                                      {scopeTree.map(site => (
                                        <option key={site.id} value={site.id}>{site.name}</option>
                                      ))}
                                    </select>
                                    <Building2 size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-blue-400/60 pointer-events-none" />
                                    <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
                                  </div>

                                  {scanScope === 'segment' && selectedSiteId && (
                                    <div className="relative">
                                      <select
                                        value={selectedSegmentId ?? ''}
                                        onChange={(e) => {
                                          const v = e.target.value ? Number(e.target.value) : undefined;
                                          if (v) handleSegmentSelect(v);
                                        }}
                                        className="bg-slate-900/80 border border-slate-700/60 rounded-lg text-teal-300 text-[11px] font-semibold py-1.5 pl-7 pr-6 focus:outline-none focus:border-teal-500/50 appearance-none"
                                      >
                                        <option value="">Segment Seçin</option>
                                        {scopeTree.find(s => s.id === selectedSiteId)?.segments.map(seg => (
                                          <option key={seg.id} value={seg.id}>
                                            {seg.name}{seg.network_range ? ` (${seg.network_range})` : ''}
                                          </option>
                                        ))}
                                      </select>
                                      <Network size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-teal-400/60 pointer-events-none" />
                                      <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Topology Discovery */}
                          <div className="space-y-3">
                            <label className="text-cyan-400 font-bold flex items-center gap-2 text-[11px] uppercase tracking-wider">
                              <Zap size={13} />
                              Topoloji Keşfi
                            </label>
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={terminalInput.connectionType}
                                onChange={(e) => setTerminalInput({ ...terminalInput, connectionType: e.target.value })}
                                className="bg-slate-900/80 border border-slate-700/60 rounded-lg text-cyan-400 text-[11px] font-semibold py-2 px-3 focus:outline-none focus:border-cyan-500/50 appearance-none"
                              >
                                <option value="SNMP">SNMP</option>
                                <option value="SSH">SSH</option>
                                <option value="TELNET">TELNET</option>
                                <option value="SERIAL">SERIAL</option>
                                <option value="OTHER">OTHER</option>
                              </select>
                              <input
                                autoFocus
                                type="text"
                                value={terminalInput.ip}
                                onChange={(e) => setTerminalInput({ ...terminalInput, ip: e.target.value })}
                                placeholder={selectedSegmentId ? 'Segment CIDR otomatik dolduruldu' : 'e.g. 192.168.1.1'}
                                className="bg-slate-900/80 border border-slate-700/60 rounded-lg text-white text-xs w-48 focus:outline-none focus:border-cyan-500/50 px-3 py-2 placeholder-slate-700"
                                onKeyDown={(e) => e.key === 'Enter' && handleTerminalStart()}
                              />
                              <button
                                onClick={handleTerminalStart}
                                className="px-4 py-2 bg-slate-800/80 hover:bg-slate-700/80 text-white text-xs rounded-lg border border-slate-700/60 hover:border-slate-600 transition-colors flex items-center gap-1.5 font-medium"
                              >
                                <Send size={12} />
                                CONNECT
                              </button>
                            </div>
                          </div>

                          {/* Quick Scan */}
                          <div className="space-y-3 border-t border-slate-800/40 pt-4">
                            <label className="text-sky-400 font-bold flex items-center gap-2 text-[11px] uppercase tracking-wider">
                              <Activity size={13} />
                              Quick Scan
                            </label>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={scannerSubnet}
                                onChange={(e) => setScannerSubnet(e.target.value)}
                                placeholder="192.168.1.10 veya 192.168.1.0/24"
                                className="bg-slate-900/80 border border-slate-700/60 rounded-lg text-white text-xs px-3 py-2 w-64 focus:border-sky-500/50 outline-none transition-colors placeholder-slate-700"
                                onKeyDown={(e) => e.key === 'Enter' && !scannerLoading && !isScannerRunning && handleSubnetScan()}
                              />
                              <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={handleSubnetScan}
                                disabled={scannerLoading || isScannerRunning}
                                className={`px-5 py-2 text-xs font-semibold rounded-lg border transition-all flex items-center gap-2 ${
                                  scannerLoading || isScannerRunning
                                    ? 'bg-slate-800/60 border-slate-700/40 text-slate-600 cursor-not-allowed'
                                    : 'bg-gradient-to-r from-cyan-600/90 to-sky-500/90 border-cyan-400/30 text-white shadow-lg shadow-cyan-500/15 hover:shadow-cyan-500/30'
                                }`}
                              >
                                <Activity size={13} className={scannerLoading || isScannerRunning ? 'animate-pulse' : ''} />
                                {scannerLoading || isScannerRunning ? 'SCANNING...' : 'TARA'}
                              </motion.button>
                            </div>
                            <p className="text-[9px] text-slate-600 leading-relaxed">
                              Verdiğiniz IP veya subnet üzerindeki cihazları keşfederek envantere ekler.
                            </p>
                          </div>
                        </motion.div>
                      )}

                      {terminalStep === 'CREDS' && (
                        <motion.div
                          key="creds"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className="space-y-4"
                        >
                          <div className="flex items-center gap-2 text-slate-400 text-xs">
                            <Lock size={13} className="text-amber-400" />
                            <span>
                              Bağlantı: <span className="text-cyan-400 font-bold">{terminalInput.connectionType}</span> {currentTargetIp}
                            </span>
                          </div>

                          <div className="space-y-3 bg-slate-900/50 rounded-xl border border-slate-800/40 p-4">
                            <div className="flex items-center gap-3">
                              <span className="text-slate-500 text-xs w-16">login as:</span>
                              <input
                                type="text"
                                value={terminalInput.username}
                                onChange={(e) => setTerminalInput({ ...terminalInput, username: e.target.value })}
                                className="bg-transparent text-white text-xs focus:outline-none flex-1 border-b border-slate-800 pb-1 focus:border-cyan-500/50"
                                autoFocus
                                placeholder="(snmp-v3-user or empty for v2c)"
                                autoComplete="off"
                              />
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-slate-500 text-xs w-16">password:</span>
                              <input
                                type="password"
                                value={terminalInput.community}
                                onChange={(e) => setTerminalInput({ ...terminalInput, community: e.target.value })}
                                className="bg-transparent text-white text-xs focus:outline-none flex-1 border-b border-slate-800 pb-1 focus:border-cyan-500/50"
                                onKeyDown={(e) => e.key === 'Enter' && handleTerminalValidate()}
                                placeholder="(community string)"
                              />
                            </div>
                            <p className="text-[9px] text-slate-600 pt-1">
                              {terminalInput.connectionType === 'SNMP'
                                ? 'SNMP v2c/v3 auto-negotiation enabled.'
                                : `Authentication for ${terminalInput.connectionType} session.`}
                            </p>
                          </div>

                          <div className="flex gap-3">
                            <motion.button
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={handleTerminalValidate}
                              className="px-5 py-2 bg-slate-800/80 hover:bg-slate-700/80 text-white text-xs border border-slate-700/60 rounded-lg font-medium flex items-center gap-1.5 transition-colors"
                            >
                              <Send size={12} />
                              Submit
                            </motion.button>
                            <button
                              onClick={() => setTerminalStep('INIT')}
                              className="text-red-400 hover:text-red-300 px-4 py-2 text-xs font-medium transition-colors"
                            >
                              ^C Cancel
                            </button>
                          </div>
                        </motion.div>
                      )}

                      {terminalStep === 'LOGS' && (
                        <motion.div
                          key="logs"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="text-cyan-400 flex items-center gap-2 text-xs"
                        >
                          <div className="w-4 h-4 rounded-full border-2 border-cyan-500/50 border-t-cyan-400 animate-spin" />
                          <span>Scanning active... awaiting results...</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div ref={logsEndRef} />
                </div>

                {/* Status Bar */}
                <div className="bg-slate-950/80 border-t border-slate-800/50 px-4 py-1.5 text-[10px] flex justify-between items-center">
                  <span className={`font-semibold uppercase tracking-wider ${statusColor}`}>
                    {discoveryStatus.toUpperCase()}
                  </span>
                  <div className="flex gap-3">
                    {(discoveryStatus === 'running' || discoveryStatus === 'paused') && (
                      <button
                        onClick={() => {
                          stopDiscovery();
                          if (discoveryStatus !== 'running') {
                            addLog('Tarama kullanıcı tarafından durduruldu.', 'warning');
                            setIsScannerRunning(false);
                            setScannerLoading(false);
                          }
                        }}
                        className="text-red-400 hover:text-red-300 font-bold uppercase tracking-wide transition-colors"
                      >
                        [STOP]
                      </button>
                    )}
                    {discoveryStatus === 'paused' && (
                      <button onClick={resumeDiscovery} className="text-yellow-400 hover:text-yellow-300 font-bold uppercase tracking-wide transition-colors">
                        [RESUME]
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Panel: Unknown Devices */}
              <div className="w-56 bg-slate-900/30 flex flex-col">
                <div className="px-3.5 py-2.5 border-b border-slate-800/50 bg-slate-900/50">
                  <h3 className="text-[10px] font-bold text-slate-400 flex items-center gap-2 uppercase tracking-wider">
                    <ShieldQuestion size={12} className="text-yellow-500" />
                    Unknown Devices
                    {unknownDevicesList.length > 0 && (
                      <span className="ml-auto bg-yellow-500/15 text-yellow-400 px-1.5 py-0.5 rounded-full text-[9px] font-bold">
                        {unknownDevicesList.length}
                      </span>
                    )}
                  </h3>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1.5 scrollbar-thin scrollbar-thumb-slate-800">
                  {unknownDevicesList.length === 0 ? (
                    <div className="text-center py-10 text-slate-700 text-[10px] italic">
                      No unknown devices found.
                    </div>
                  ) : (
                    unknownDevicesList.map((ip) => (
                      <motion.div
                        key={ip}
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        onClick={() => {
                          setUnknownDevice(ip);
                          setCurrentTargetIp(ip);
                          setTerminalStep('CREDS');
                          setTerminalInput((prev) => ({ ...prev, ip }));
                        }}
                        className={`
                          p-2.5 rounded-xl border text-xs cursor-pointer transition-all
                          ${currentTargetIp === ip
                            ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-200 shadow-sm shadow-yellow-500/10'
                            : 'bg-slate-800/40 border-slate-700/40 text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 hover:border-slate-600/50'
                          }
                        `}
                      >
                        <div className="font-mono font-bold text-[11px]">{ip}</div>
                        <div className="text-[9px] opacity-60 mt-0.5 flex items-center gap-1">
                          <Lock size={8} />
                          Auth Required
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default DiscoveryPanel;
