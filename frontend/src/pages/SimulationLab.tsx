import React, { useState, useRef, useEffect } from 'react';
import {
  FlaskConical, PenTool, Layers, Radar, Eye, Activity, BarChart3,
  Plus, FolderOpen, Download, Upload, Trash2, Save, ChevronDown,
  Copy, Bell,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSimulation } from '../context/SimulationContext';
import Breadcrumb from '../components/ui/Breadcrumb';
import NetworkDesigner from '../components/simulation/NetworkDesigner';
import TemplateGallery from '../components/simulation/TemplateGallery';
import ScanSimulator from '../components/simulation/ScanSimulator';
import TopologyPreview from '../components/simulation/TopologyPreview';
import TrafficSimulator from '../components/simulation/TrafficSimulator';
import SimulationStats from '../components/simulation/SimulationStats';
import ConfirmDialog from '../components/simulation/ConfirmDialog';

type TabId = 'designer' | 'templates' | 'scan' | 'topology' | 'traffic' | 'stats';

interface Tab {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const TABS: Tab[] = [
  { id: 'designer', label: 'Ağ Tasarımcısı', icon: <PenTool size={16} /> },
  { id: 'templates', label: 'Şablonlar', icon: <Layers size={16} /> },
  { id: 'scan', label: 'Tarama', icon: <Radar size={16} /> },
  { id: 'topology', label: 'Topoloji', icon: <Eye size={16} /> },
  { id: 'traffic', label: 'Trafik', icon: <Activity size={16} /> },
  { id: 'stats', label: 'İstatistikler', icon: <BarChart3 size={16} /> },
];

const SimulationLab: React.FC = () => {
  const {
    network, savedNetworks, createNetwork, loadNetwork, deleteNetwork,
    saveNetwork, importNetwork, exportNetwork, cloneNetwork, alerts,
  } = useSimulation();

  const [activeTab, setActiveTab] = useState<TabId>('designer');
  const [showNetworkMenu, setShowNetworkMenu] = useState(false);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newNetworkName, setNewNetworkName] = useState('');
  const [newNetworkDesc, setNewNetworkDesc] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const unacknowledgedAlertCount = alerts.filter(a => !a.acknowledged).length;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowNetworkMenu(false);
      }
    };
    if (showNetworkMenu) {
      document.addEventListener('mousedown', handler);
      return () => document.removeEventListener('mousedown', handler);
    }
  }, [showNetworkMenu]);

  const handleCreate = () => {
    if (!newNetworkName.trim()) return;
    createNetwork(newNetworkName.trim(), newNetworkDesc.trim());
    setShowNewDialog(false);
    setNewNetworkName('');
    setNewNetworkDesc('');
    setActiveTab('designer');
  };

  const handleExport = () => {
    const json = exportNetwork();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${network?.name || 'simulation'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      importNetwork(text);
      setActiveTab('designer');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDeleteConfirmed = () => {
    if (deleteConfirmId) {
      deleteNetwork(deleteConfirmId);
      setDeleteConfirmId(null);
    }
  };

  const handleClone = (id: string) => {
    cloneNetwork(id);
    setShowNetworkMenu(false);
    setActiveTab('designer');
  };

  return (
    <div className="h-full flex flex-col bg-slate-950">
      {/* Header */}
      <div className="px-8 pt-6 pb-0">
        <Breadcrumb items={[{ label: 'Simülasyon Laboratuvarı' }]} />

        <div className="flex justify-between items-start mt-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-violet-500/20 to-cyan-500/20 border border-violet-500/20">
              <FlaskConical size={24} className="text-violet-400" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">Simülasyon Laboratuvarı</h2>
              <p className="text-slate-400 text-sm mt-0.5">
                Sanal ağlar oluşturun, tarama yapın ve tüm özellikleri test edin
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Alert Badge */}
            {unacknowledgedAlertCount > 0 && (
              <button onClick={() => setActiveTab('stats')}
                className="relative flex items-center gap-1.5 px-3 py-2.5 bg-amber-600/10 border border-amber-500/20 rounded-xl text-xs text-amber-400 hover:bg-amber-600/20 transition-all">
                <Bell size={14} />
                <span className="font-bold">{unacknowledgedAlertCount}</span>
              </button>
            )}

            {/* Network Selector */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowNetworkMenu(!showNetworkMenu)}
                className="flex items-center gap-2 px-4 py-2.5 bg-slate-800/60 border border-slate-700/50 rounded-xl text-sm text-slate-300 hover:text-white hover:border-slate-600 transition-all"
              >
                <FolderOpen size={16} />
                <span className="max-w-[180px] truncate">{network?.name || 'Ağ Seçin'}</span>
                <ChevronDown size={14} className="text-slate-500" />
              </button>

              <AnimatePresence>
                {showNetworkMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-12 w-80 bg-slate-900/95 backdrop-blur-xl border border-slate-700/60 rounded-xl shadow-2xl overflow-hidden z-50"
                  >
                    <div className="p-2 border-b border-slate-800/50">
                      <button
                        onClick={() => { setShowNetworkMenu(false); setShowNewDialog(true); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-cyan-400 hover:bg-slate-800/50 rounded-lg transition-colors"
                      >
                        <Plus size={14} /> Yeni Ağ Oluştur
                      </button>
                      <button
                        onClick={() => { setShowNetworkMenu(false); fileInputRef.current?.click(); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800/50 rounded-lg transition-colors"
                      >
                        <Upload size={14} /> JSON İçe Aktar
                      </button>
                    </div>
                    {savedNetworks.length > 0 && (
                      <div className="p-2 max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
                        <div className="text-[9px] text-slate-600 uppercase tracking-wider px-3 py-1 mb-1">Kayıtlı Ağlar</div>
                        {savedNetworks.map(n => (
                          <div key={n.id}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer group transition-colors ${
                              network?.id === n.id
                                ? 'bg-cyan-500/10 text-cyan-400'
                                : 'text-slate-300 hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex-1 min-w-0" onClick={() => { loadNetwork(n.id); setShowNetworkMenu(false); }}>
                              <div className="text-sm font-medium truncate">{n.name}</div>
                              <div className="text-[10px] text-slate-500">
                                {n.devices.length} cihaz · {n.connections.length} bağlantı
                              </div>
                            </div>
                            <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={(e) => { e.stopPropagation(); handleClone(n.id); }}
                                className="text-slate-500 hover:text-violet-400 transition-colors p-1" title="Klonla"
                              >
                                <Copy size={12} />
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(n.id); setShowNetworkMenu(false); }}
                                className="text-slate-600 hover:text-red-400 transition-colors p-1" title="Sil"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {network && (
              <>
                <button onClick={saveNetwork}
                  className="flex items-center gap-1.5 px-3 py-2.5 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-xl text-sm font-medium transition-all">
                  <Save size={16} /> Kaydet
                </button>
                <button onClick={handleExport}
                  className="flex items-center gap-1.5 px-3 py-2.5 bg-slate-700/30 hover:bg-slate-700/50 text-slate-300 border border-slate-600/30 rounded-xl text-sm transition-all">
                  <Download size={16} /> Dışa Aktar
                </button>
              </>
            )}
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex gap-1 mt-6 border-b border-slate-800/50 -mx-2">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all rounded-t-lg mx-0.5 ${
                activeTab === tab.id
                  ? 'text-cyan-400'
                  : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/30'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'stats' && unacknowledgedAlertCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              )}
              {activeTab === tab.id && (
                <motion.div
                  layoutId="sim-tab-indicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full"
                  transition={{ type: 'spring', damping: 30, stiffness: 400 }}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Auto-save indicator */}
      {network && (
        <div className="px-8 py-1 bg-slate-900/30 border-b border-slate-800/30 flex items-center justify-between text-[9px] text-slate-600">
          <span>Otomatik kayıt aktif (30 saniyede bir)</span>
          <span>Son güncelleme: {network.updatedAt ? new Date(network.updatedAt).toLocaleTimeString('tr-TR') : '—'}</span>
        </div>
      )}

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {activeTab === 'designer' && <NetworkDesigner />}
            {activeTab === 'templates' && <TemplateGallery />}
            {activeTab === 'scan' && <ScanSimulator />}
            {activeTab === 'topology' && <TopologyPreview />}
            {activeTab === 'traffic' && <TrafficSimulator />}
            {activeTab === 'stats' && <SimulationStats />}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Hidden file input for import */}
      <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImport} />

      {/* New Network Dialog */}
      <AnimatePresence>
        {showNewDialog && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setShowNewDialog(false)}
          >
            <motion.div
              initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-slate-950 border border-slate-700/50 rounded-2xl shadow-2xl w-[440px] p-6 space-y-5"
            >
              <div>
                <h3 className="text-lg font-bold text-white">Yeni Simülasyon Ağı</h3>
                <p className="text-xs text-slate-500 mt-1">Boş bir ağ oluşturun ve cihazlarınızı ekleyin.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Ağ Adı *</label>
                  <input
                    value={newNetworkName}
                    onChange={e => setNewNetworkName(e.target.value)}
                    placeholder="örn. Test Lab Ağı"
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500/50"
                    autoFocus
                    onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Açıklama</label>
                  <textarea
                    value={newNetworkDesc}
                    onChange={e => setNewNetworkDesc(e.target.value)}
                    placeholder="Opsiyonel açıklama..."
                    rows={2}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500/50 resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button onClick={() => setShowNewDialog(false)}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
                  İptal
                </button>
                <button onClick={handleCreate} disabled={!newNetworkName.trim()}
                  className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
                  Oluştur
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Network Confirmation */}
      <AnimatePresence>
        {deleteConfirmId && (
          <ConfirmDialog
            title="Ağı Sil"
            message={`"${savedNetworks.find(n => n.id === deleteConfirmId)?.name || 'Bu ağ'}" kalıcı olarak silinecektir. Bu işlem geri alınamaz.`}
            confirmLabel="Kalıcı Olarak Sil"
            onConfirm={handleDeleteConfirmed}
            onCancel={() => setDeleteConfirmId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default SimulationLab;
