import React, { useRef, useEffect, useState } from 'react';
import {
  Terminal, Play, Pause, Square, CheckCircle2, AlertCircle,
  ShieldQuestion, Activity, ChevronDown, Download, RotateCcw,
  Shield,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useSimulation } from '../../context/SimulationContext';
import { SimScanType } from '../../types/simulation';

const SCAN_TYPE_OPTIONS: { id: SimScanType; label: string; description: string }[] = [
  { id: 'quick', label: 'Hızlı Tarama', description: 'En yaygın 100 portu tarar' },
  { id: 'full', label: 'Tam Port Taraması', description: 'Tüm 65535 portu tarar, OS tespiti dahil' },
  { id: 'os-detection', label: 'OS Tespiti', description: 'İşletim sistemi parmak izi analizi' },
  { id: 'vulnerability', label: 'Güvenlik Açığı Taraması', description: 'Bilinen CVE ve zafiyetleri tarar' },
  { id: 'stealth', label: 'Gizli SYN Taraması', description: 'Bağlantı kurmadan SYN taraması' },
];

const ScanSimulator: React.FC = () => {
  const { network, scanState, startScan, pauseScan, resumeScan, stopScan } = useSimulation();
  const logsEndRef = useRef<HTMLDivElement>(null);
  const [selectedSubnet, setSelectedSubnet] = useState('');
  const [selectedScanType, setSelectedScanType] = useState<SimScanType>('quick');
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [scanState.logs]);

  useEffect(() => {
    if (scanState.status !== 'scanning' || !scanState.startedAt) {
      return;
    }
    const timer = setInterval(() => {
      setElapsed(Math.round((Date.now() - scanState.startedAt!) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [scanState.status, scanState.startedAt]);

  useEffect(() => {
    if (scanState.status === 'idle') setElapsed(0);
  }, [scanState.status]);

  const handleExportLogs = () => {
    const lines = scanState.logs.map(l =>
      `[${new Date(l.timestamp).toLocaleTimeString('tr-TR')}] [${l.type.toUpperCase()}] ${l.message}`
    );

    if (scanState.vulnerabilitiesFound && scanState.vulnerabilitiesFound.length > 0) {
      lines.push('', '=== GÜVENLİK AÇIKLARI ===');
      scanState.vulnerabilitiesFound.forEach(v => {
        lines.push(`${v.cve} | ${v.severity.toUpperCase()} | CVSS: ${v.cvss} | ${v.title}`);
        lines.push(`  Açıklama: ${v.description}`);
        if (v.remediation) lines.push(`  Çözüm: ${v.remediation}`);
      });
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scan-results-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const progressColor = scanState.status === 'completed' ? 'from-emerald-500 to-cyan-500'
    : scanState.status === 'scanning' ? 'from-cyan-500 to-blue-500'
    : 'from-slate-600 to-slate-700';

  const deviceCount = network?.devices.length ?? 0;
  const discoveredCount = scanState.discoveredDevices.length;
  const vulnCount = scanState.vulnerabilitiesFound?.length ?? 0;

  if (!network || deviceCount === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <Terminal size={48} className="text-slate-700 mx-auto" />
          <p className="text-slate-500 text-sm">Tarama simülasyonu için önce ağ tasarımcısında cihaz ekleyin.</p>
          <p className="text-slate-600 text-xs">veya Şablonlar sekmesinden hazır bir ağ yükleyin.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-800/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl ${scanState.status === 'scanning' ? 'bg-cyan-500/15' : 'bg-slate-800/50'}`}>
            <Terminal size={20} className={scanState.status === 'scanning' ? 'text-cyan-400 animate-pulse' : 'text-slate-500'} />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Tarama Simülasyonu</h3>
            <p className="text-[11px] text-slate-500">
              {scanState.status === 'idle' && 'Tarama başlatmaya hazır'}
              {scanState.status === 'scanning' && `Taranıyor: ${scanState.currentTarget || '...'}`}
              {scanState.status === 'paused' && 'Tarama duraklatıldı — devam ettirmek için butona basın'}
              {scanState.status === 'completed' && `${discoveredCount} cihaz keşfedildi${vulnCount > 0 ? ` · ${vulnCount} güvenlik açığı` : ''}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {scanState.status === 'idle' || scanState.status === 'completed' ? (
            <>
              {/* Scan Type Selector */}
              <div className="relative">
                <select
                  value={selectedScanType}
                  onChange={e => setSelectedScanType(e.target.value as SimScanType)}
                  className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500/50 appearance-none pr-8"
                >
                  {SCAN_TYPE_OPTIONS.map(opt => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
                <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>

              {/* Subnet Selector */}
              <div className="relative">
                <select
                  value={selectedSubnet}
                  onChange={e => setSelectedSubnet(e.target.value)}
                  className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500/50 appearance-none pr-8"
                >
                  <option value="">Tüm Subnetler</option>
                  {network.subnets.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => startScan(selectedSubnet || undefined, selectedScanType)}
                className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 transition-all"
              >
                {selectedScanType === 'vulnerability' ? <Shield size={16} /> : <Play size={16} />}
                {scanState.status === 'completed' ? 'Yeniden Tara' : 'Taramayı Başlat'}
              </motion.button>
            </>
          ) : (
            <>
              {scanState.status === 'paused' && (
                <button onClick={resumeScan}
                  className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-lg text-xs font-medium transition-all">
                  <RotateCcw size={14} /> Devam Et
                </button>
              )}
              {scanState.status === 'scanning' && (
                <button onClick={pauseScan}
                  className="flex items-center gap-1.5 px-3 py-2 bg-amber-600/15 hover:bg-amber-600/25 text-amber-400 border border-amber-600/30 rounded-lg text-xs font-medium transition-all">
                  <Pause size={14} /> Duraklat
                </button>
              )}
              <button onClick={stopScan}
                className="flex items-center gap-1.5 px-3 py-2 bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-600/30 rounded-lg text-xs font-medium transition-all">
                <Square size={14} /> Durdur
              </button>
            </>
          )}

          {scanState.logs.length > 0 && (
            <button onClick={handleExportLogs}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-700/30 hover:bg-slate-700/50 text-slate-400 border border-slate-600/30 rounded-lg text-xs transition-all"
              title="Tarama sonuçlarını dışa aktar">
              <Download size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Scan Type Info */}
      {scanState.status === 'idle' && (
        <div className="px-6 py-2 border-b border-slate-800/30 bg-slate-900/30">
          <p className="text-[10px] text-slate-500">
            {SCAN_TYPE_OPTIONS.find(o => o.id === selectedScanType)?.description}
          </p>
        </div>
      )}

      {/* Progress */}
      {scanState.status !== 'idle' && (
        <div className="px-6 py-3 border-b border-slate-800/50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">İlerleme</span>
            <span className="text-xs text-white font-bold">{scanState.progress}%</span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${scanState.progress}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className={`h-full bg-gradient-to-r ${progressColor} rounded-full`}
            />
          </div>
          <div className="flex justify-between mt-2 text-[10px] text-slate-600">
            <span>{discoveredCount} / {deviceCount} cihaz</span>
            <div className="flex gap-3">
              {vulnCount > 0 && <span className="text-red-400">{vulnCount} güvenlik açığı</span>}
              <span>Süre: {elapsed}s</span>
            </div>
          </div>
        </div>
      )}

      {/* Terminal Output */}
      <div className="flex-1 overflow-y-auto bg-slate-950 font-mono p-5 space-y-1 scrollbar-thin scrollbar-thumb-slate-800">
        <div className="text-slate-600 text-xs mb-3 space-y-0.5">
          <p className="text-slate-500">NetMapper Simulation Engine [Version 1.0.0]</p>
          <p className="text-emerald-600">Simülasyon ortamı hazır. Taramayı başlatabilirsiniz.</p>
          <p className="text-slate-700">{'─'.repeat(60)}</p>
        </div>

        {scanState.logs.map((log) => (
          <motion.div
            key={log.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.15 }}
            className="flex gap-2 text-xs leading-relaxed"
          >
            <span className="text-slate-700 flex-shrink-0">
              [{new Date(log.timestamp).toLocaleTimeString('tr-TR')}]
            </span>
            <span className={`flex items-start gap-1.5 ${
              log.type === 'error' ? 'text-red-400' :
              log.type === 'success' ? 'text-emerald-400' :
              log.type === 'warning' ? 'text-yellow-400' :
              'text-slate-400'
            }`}>
              {log.type === 'success' && <CheckCircle2 size={12} className="flex-shrink-0 mt-0.5" />}
              {log.type === 'error' && <AlertCircle size={12} className="flex-shrink-0 mt-0.5" />}
              {log.type === 'warning' && <ShieldQuestion size={12} className="flex-shrink-0 mt-0.5" />}
              <span className="break-all">{log.message}</span>
            </span>
          </motion.div>
        ))}

        {scanState.status === 'scanning' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-2 text-cyan-400 text-xs mt-2"
          >
            <Activity size={12} className="animate-pulse" />
            <span>Scanning active...</span>
            <span className="animate-pulse">_</span>
          </motion.div>
        )}

        {scanState.status === 'paused' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="flex items-center gap-2 text-amber-400 text-xs mt-2"
          >
            <Pause size={12} />
            <span>Tarama duraklatıldı... Devam ettirmek için butona basın</span>
          </motion.div>
        )}

        <div ref={logsEndRef} />
      </div>

      {/* Vulnerability Summary (when scan completed with vulns) */}
      {scanState.status === 'completed' && vulnCount > 0 && (
        <div className="px-6 py-3 border-t border-slate-800/50 bg-red-950/20">
          <div className="flex items-center gap-2 mb-2">
            <Shield size={14} className="text-red-400" />
            <span className="text-xs font-bold text-red-400">{vulnCount} Güvenlik Açığı Tespit Edildi</span>
          </div>
          <div className="flex gap-3 text-[10px]">
            {['critical', 'high', 'medium', 'low'].map(sev => {
              const count = scanState.vulnerabilitiesFound?.filter(v => v.severity === sev).length ?? 0;
              if (count === 0) return null;
              const colors: Record<string, string> = { critical: 'text-red-400', high: 'text-orange-400', medium: 'text-amber-400', low: 'text-blue-400' };
              return <span key={sev} className={colors[sev]}>{count} {sev.toUpperCase()}</span>;
            })}
          </div>
        </div>
      )}

      {/* Status Bar */}
      <div className="px-6 py-2 bg-slate-900/80 border-t border-slate-800/50 flex justify-between items-center text-[10px]">
        <span className={`font-bold uppercase tracking-wider ${
          scanState.status === 'scanning' ? 'text-cyan-400' :
          scanState.status === 'paused' ? 'text-yellow-400' :
          scanState.status === 'completed' ? 'text-emerald-400' :
          'text-slate-600'
        }`}>
          {scanState.status === 'idle' ? 'READY' : scanState.status.toUpperCase()}
        </span>
        <div className="flex items-center gap-4 text-slate-500">
          <span>Tür: {SCAN_TYPE_OPTIONS.find(o => o.id === (scanState.status !== 'idle' ? scanState.scanType : selectedScanType))?.label}</span>
          <span>Cihaz: {deviceCount}</span>
          <span>Keşfedilen: {discoveredCount}</span>
          <span>Subnet: {network.subnets.length}</span>
        </div>
      </div>
    </div>
  );
};

export default ScanSimulator;
