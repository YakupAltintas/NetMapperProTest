import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  Building, Building2, Server, Wifi, Globe, Layers, ArrowRight,
  Plus, Pencil, Trash2, Save, X, PackagePlus, ChevronDown,
  CheckSquare, Square, Monitor, Router, Shield,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { NETWORK_TEMPLATES } from '../../data/networkTemplates';
import { useSimulation } from '../../context/SimulationContext';
import { SimTemplate } from '../../types/simulation';
import ConfirmDialog from './ConfirmDialog';

const CUSTOM_TEMPLATES_KEY = 'netmapper-sim-custom-templates';

function loadCustomTemplates(): SimTemplate[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function persistCustomTemplates(templates: SimTemplate[]) {
  try {
    localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(templates));
  } catch (e) {
    console.warn('Failed to persist custom templates', e);
  }
}

const iconMap: Record<string, React.ReactNode> = {
  Building: <Building size={28} />,
  Building2: <Building2 size={28} />,
  Server: <Server size={28} />,
  Wifi: <Wifi size={28} />,
  Globe: <Globe size={28} />,
  PackagePlus: <PackagePlus size={28} />,
};

const categoryLabels: Record<string, string> = {
  'small-office': 'SOHO',
  enterprise: 'Kurumsal',
  datacenter: 'Veri Merkezi',
  iot: 'IoT',
  isp: 'ISP',
  custom: 'Özel',
};

const CATEGORY_COLORS: Record<string, string> = {
  'small-office': 'from-cyan-500 to-blue-500',
  enterprise: 'from-violet-500 to-purple-500',
  datacenter: 'from-orange-500 to-red-500',
  iot: 'from-emerald-500 to-teal-500',
  isp: 'from-pink-500 to-rose-500',
  custom: 'from-amber-500 to-orange-500',
};

const TemplateGallery: React.FC = () => {
  const { loadTemplate, network } = useSimulation();
  const [customTemplates, setCustomTemplates] = useState<SimTemplate[]>(loadCustomTemplates);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SimTemplate | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState<SimTemplate['category']>('custom');
  const [selectedDeviceIds, setSelectedDeviceIds] = useState<Set<string>>(new Set());
  const [showDeviceList, setShowDeviceList] = useState(false);

  useEffect(() => {
    persistCustomTemplates(customTemplates);
  }, [customTemplates]);

  const selectedStats = useMemo(() => {
    if (!network) return { devices: 0, connections: 0, subnets: 0 };
    const filteredConnections = network.connections.filter(
      c => selectedDeviceIds.has(c.sourceId) && selectedDeviceIds.has(c.targetId)
    );
    const filteredSubnets = new Set(
      network.devices.filter(d => selectedDeviceIds.has(d.id)).map(d => d.subnet)
    );
    return {
      devices: selectedDeviceIds.size,
      connections: filteredConnections.length,
      subnets: filteredSubnets.size,
    };
  }, [network, selectedDeviceIds]);

  const handleLoad = (template: SimTemplate) => {
    loadTemplate(template.network);
  };

  const handleSaveAsTemplate = useCallback(() => {
    if (!network || !formName.trim() || selectedDeviceIds.size === 0) return;
    const filteredDevices = network.devices.filter(d => selectedDeviceIds.has(d.id));
    const filteredConnections = network.connections.filter(
      c => selectedDeviceIds.has(c.sourceId) && selectedDeviceIds.has(c.targetId)
    );
    const filteredSubnets = [...new Set(filteredDevices.map(d => d.subnet))];
    const filteredVlans = (network.vlans || [])
      .map(v => ({ ...v, deviceIds: v.deviceIds.filter(id => selectedDeviceIds.has(id)) }))
      .filter(v => v.deviceIds.length > 0);
    const filteredGroups = (network.groups || [])
      .map(g => ({ ...g, deviceIds: g.deviceIds.filter(id => selectedDeviceIds.has(id)) }))
      .filter(g => g.deviceIds.length > 0);
    const filteredAcl = (network.aclRules || []).filter(
      r => selectedDeviceIds.has(r.sourceDeviceId) && selectedDeviceIds.has(r.destDeviceId)
    );

    const template: SimTemplate = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: formName.trim(),
      description: formDesc.trim(),
      category: formCategory,
      deviceCount: filteredDevices.length,
      connectionCount: filteredConnections.length,
      icon: 'PackagePlus',
      color: CATEGORY_COLORS[formCategory] || CATEGORY_COLORS.custom,
      network: {
        name: formName.trim(),
        description: formDesc.trim(),
        devices: JSON.parse(JSON.stringify(filteredDevices)),
        connections: JSON.parse(JSON.stringify(filteredConnections)),
        subnets: filteredSubnets,
        vlans: JSON.parse(JSON.stringify(filteredVlans)),
        groups: JSON.parse(JSON.stringify(filteredGroups)),
        aclRules: JSON.parse(JSON.stringify(filteredAcl)),
      },
      isCustom: true,
    };
    setCustomTemplates(prev => [...prev, template]);
    resetForm();
  }, [network, formName, formDesc, formCategory, selectedDeviceIds]);

  const handleUpdateTemplate = useCallback(() => {
    if (!editingTemplate || !formName.trim()) return;
    setCustomTemplates(prev => prev.map(t =>
      t.id === editingTemplate.id
        ? {
            ...t,
            name: formName.trim(),
            description: formDesc.trim(),
            category: formCategory,
            color: CATEGORY_COLORS[formCategory] || CATEGORY_COLORS.custom,
            network: { ...t.network, name: formName.trim(), description: formDesc.trim() },
          }
        : t
    ));
    resetForm();
  }, [editingTemplate, formName, formDesc, formCategory]);

  const handleDeleteConfirmed = useCallback(() => {
    if (!deleteConfirmId) return;
    setCustomTemplates(prev => prev.filter(t => t.id !== deleteConfirmId));
    setDeleteConfirmId(null);
  }, [deleteConfirmId]);

  const openEditDialog = (template: SimTemplate) => {
    setEditingTemplate(template);
    setFormName(template.name);
    setFormDesc(template.description);
    setFormCategory(template.category);
  };

  const resetForm = () => {
    setShowSaveDialog(false);
    setEditingTemplate(null);
    setFormName('');
    setFormDesc('');
    setFormCategory('custom');
    setSelectedDeviceIds(new Set());
    setShowDeviceList(false);
  };

  const allTemplates = [...NETWORK_TEMPLATES, ...customTemplates];
  const isDialogOpen = showSaveDialog || !!editingTemplate;

  const renderTemplateCard = (template: SimTemplate, idx: number) => {
    const isCustom = !!(template as SimTemplate & { isCustom?: boolean }).isCustom;
    return (
      <motion.div
        key={template.id}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: idx * 0.06, duration: 0.4 }}
        className="group relative bg-slate-800/60 backdrop-blur-sm border border-slate-700/50 rounded-2xl overflow-hidden hover:border-slate-600/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
      >
        {/* Custom badge + actions */}
        {isCustom && (
          <div className="absolute top-3 right-3 z-20 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => { e.stopPropagation(); openEditDialog(template); }}
              className="p-1.5 bg-slate-900/80 backdrop-blur-sm border border-slate-700/50 rounded-lg text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-all"
              title="Düzenle"
            >
              <Pencil size={12} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(template.id); }}
              className="p-1.5 bg-slate-900/80 backdrop-blur-sm border border-slate-700/50 rounded-lg text-slate-400 hover:text-red-400 hover:border-red-500/30 transition-all"
              title="Sil"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}

        {/* Gradient Header */}
        <div className={`h-28 bg-gradient-to-br ${template.color} p-5 flex items-end relative overflow-hidden`}>
          <div className="absolute inset-0 bg-black/20" />
          <div className="absolute top-4 right-4 opacity-20 group-hover:opacity-30 transition-opacity transform group-hover:scale-110 duration-500">
            {iconMap[template.icon] || <Server size={28} />}
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-bold uppercase tracking-widest text-white/70 bg-white/10 px-2 py-0.5 rounded">
                {categoryLabels[template.category] || template.category}
              </span>
              {isCustom && (
                <span className="text-[9px] font-bold uppercase tracking-widest text-amber-200/80 bg-amber-500/20 px-2 py-0.5 rounded">
                  Özel
                </span>
              )}
            </div>
            <h4 className="text-lg font-bold text-white mt-1.5">{template.name}</h4>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
            {template.description}
          </p>

          <div className="flex gap-3">
            <div className="flex-1 bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
              <div className="text-[9px] text-slate-500 uppercase tracking-wider mb-0.5">Cihaz</div>
              <div className="text-lg font-bold text-white">{template.deviceCount}</div>
            </div>
            <div className="flex-1 bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
              <div className="text-[9px] text-slate-500 uppercase tracking-wider mb-0.5">Bağlantı</div>
              <div className="text-lg font-bold text-white">{template.connectionCount}</div>
            </div>
            <div className="flex-1 bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
              <div className="text-[9px] text-slate-500 uppercase tracking-wider mb-0.5">Subnet</div>
              <div className="text-lg font-bold text-white">{template.network.subnets.length}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(() => {
              const types: Record<string, number> = {};
              template.network.devices.forEach(d => {
                types[d.device_type] = (types[d.device_type] || 0) + 1;
              });
              return Object.entries(types).map(([type, count]) => (
                <span key={type} className="text-[9px] bg-slate-900/70 text-slate-400 px-2 py-0.5 rounded-md border border-slate-800/50">
                  {count}x {type}
                </span>
              ));
            })()}
          </div>

          <button
            onClick={() => handleLoad(template)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-cyan-600/20 to-blue-600/20 hover:from-cyan-600/30 hover:to-blue-600/30 text-cyan-400 border border-cyan-600/30 rounded-xl text-sm font-medium transition-all group-hover:shadow-lg group-hover:shadow-cyan-500/10 active:scale-[0.98]"
          >
            Şablonu Yükle
            <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-bold text-white flex items-center gap-2">
              <Layers size={22} className="text-cyan-400" />
              Ağ Şablonları
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              Hazır veya özel şablonlardan birini seçerek hızlıca başlayın. Mevcut ağınızı da şablon olarak kaydedebilirsiniz.
            </p>
          </div>
          {network && network.devices.length > 0 && (
            <button
              onClick={() => {
                setFormName(network.name);
                setFormDesc(network.description || '');
                setSelectedDeviceIds(new Set(network.devices.map(d => d.id)));
                setShowSaveDialog(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-600/20 to-orange-600/20 hover:from-amber-600/30 hover:to-orange-600/30 text-amber-400 border border-amber-600/30 rounded-xl text-sm font-medium transition-all shrink-0"
            >
              <Plus size={16} />
              Şablon Olarak Kaydet
            </button>
          )}
        </div>

        {/* Custom Templates Section */}
        {customTemplates.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gradient-to-r from-amber-500/30 to-transparent" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400/70">Özel Şablonlarım ({customTemplates.length})</span>
              <div className="h-px flex-1 bg-gradient-to-l from-amber-500/30 to-transparent" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
              {customTemplates.map((template, idx) => renderTemplateCard(template, idx))}
            </div>
          </div>
        )}

        {/* Built-in Templates Section */}
        <div className="space-y-4">
          {customTemplates.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gradient-to-r from-cyan-500/30 to-transparent" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400/70">Hazır Şablonlar ({NETWORK_TEMPLATES.length})</span>
              <div className="h-px flex-1 bg-gradient-to-l from-cyan-500/30 to-transparent" />
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
            {NETWORK_TEMPLATES.map((template, idx) => renderTemplateCard(template, idx))}
          </div>
        </div>
      </div>

      {/* Save / Edit Template Dialog */}
      <AnimatePresence>
        {isDialogOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={resetForm}
          >
            <motion.div
              initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-slate-950 border border-slate-700/50 rounded-2xl shadow-2xl w-[480px] p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {editingTemplate ? 'Şablonu Düzenle' : 'Şablon Olarak Kaydet'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {editingTemplate
                      ? 'Şablon bilgilerini güncelleyin.'
                      : 'Mevcut ağınızı yeniden kullanılabilir şablon olarak kaydedin.'
                    }
                  </p>
                </div>
                <button onClick={resetForm} className="p-1.5 text-slate-500 hover:text-white transition-colors">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Şablon Adı *</label>
                  <input
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="örn. DMZ Ağı"
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500/50"
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        editingTemplate ? handleUpdateTemplate() : handleSaveAsTemplate();
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Açıklama</label>
                  <textarea
                    value={formDesc}
                    onChange={e => setFormDesc(e.target.value)}
                    placeholder="Bu şablonun amacını kısaca açıklayın..."
                    rows={2}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500/50 resize-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Kategori</label>
                  <div className="flex flex-wrap gap-2">
                    {(Object.entries(categoryLabels) as [SimTemplate['category'], string][]).map(([key, label]) => (
                      <button
                        key={key}
                        onClick={() => setFormCategory(key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                          formCategory === key
                            ? 'bg-cyan-600/20 border-cyan-500/50 text-cyan-400'
                            : 'bg-slate-800/50 border-slate-700/50 text-slate-400 hover:text-white hover:border-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {!editingTemplate && network && (
                  <div className="bg-slate-900/50 border border-slate-800/50 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowDeviceList(prev => !prev)}
                      className="w-full flex items-center justify-between p-4 hover:bg-slate-800/30 transition-colors"
                    >
                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 text-left">Kaydedilecek Ağ İçeriği</div>
                        <div className="flex gap-4 text-sm">
                          <span className="text-slate-400">
                            <span className={`font-bold ${selectedDeviceIds.size === network.devices.length ? 'text-white' : 'text-cyan-400'}`}>
                              {selectedStats.devices}/{network.devices.length}
                            </span> cihaz
                          </span>
                          <span className="text-slate-400"><span className="text-white font-bold">{selectedStats.connections}</span> bağlantı</span>
                          <span className="text-slate-400"><span className="text-white font-bold">{selectedStats.subnets}</span> subnet</span>
                        </div>
                      </div>
                      <ChevronDown size={16} className={`text-slate-500 transition-transform duration-200 ${showDeviceList ? 'rotate-180' : ''}`} />
                    </button>

                    <AnimatePresence>
                      {showDeviceList && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-slate-800/50 px-3 py-2">
                            {/* Select All / None */}
                            <div className="flex items-center justify-between mb-2 px-1">
                              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Cihazları seçin</span>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDeviceIds(new Set(network.devices.map(d => d.id)))}
                                  className="text-[10px] text-cyan-400 hover:text-cyan-300 transition-colors"
                                >
                                  Tümünü Seç
                                </button>
                                <span className="text-slate-700">|</span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedDeviceIds(new Set())}
                                  className="text-[10px] text-slate-400 hover:text-white transition-colors"
                                >
                                  Hiçbirini Seçme
                                </button>
                              </div>
                            </div>

                            {/* Device List */}
                            <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent space-y-0.5">
                              {network.devices.map(device => {
                                const isSelected = selectedDeviceIds.has(device.id);
                                return (
                                  <button
                                    key={device.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDeviceIds(prev => {
                                        const next = new Set(prev);
                                        if (next.has(device.id)) {
                                          next.delete(device.id);
                                        } else {
                                          next.add(device.id);
                                        }
                                        return next;
                                      });
                                    }}
                                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all ${
                                      isSelected
                                        ? 'bg-cyan-600/10 border border-cyan-600/20'
                                        : 'bg-transparent border border-transparent hover:bg-slate-800/50'
                                    }`}
                                  >
                                    {isSelected
                                      ? <CheckSquare size={14} className="text-cyan-400 shrink-0" />
                                      : <Square size={14} className="text-slate-600 shrink-0" />
                                    }
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className={`text-xs font-medium truncate ${isSelected ? 'text-white' : 'text-slate-400'}`}>
                                          {device.hostname}
                                        </span>
                                        <span className="text-[9px] text-slate-600 bg-slate-800/80 px-1.5 py-0.5 rounded shrink-0">
                                          {device.device_type}
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-slate-500">{device.ip}</span>
                                    </div>
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${device.is_online ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button onClick={resetForm}
                  className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
                  İptal
                </button>
                <button
                  onClick={editingTemplate ? handleUpdateTemplate : handleSaveAsTemplate}
                  disabled={!formName.trim() || (!editingTemplate && selectedDeviceIds.size === 0)}
                  className="flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                >
                  <Save size={14} />
                  {editingTemplate ? 'Güncelle' : `Kaydet (${selectedStats.devices} cihaz)`}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deleteConfirmId && (
          <ConfirmDialog
            title="Şablonu Sil"
            message={`"${customTemplates.find(t => t.id === deleteConfirmId)?.name || 'Bu şablon'}" kalıcı olarak silinecektir. Bu işlem geri alınamaz.`}
            confirmLabel="Kalıcı Olarak Sil"
            onConfirm={handleDeleteConfirmed}
            onCancel={() => setDeleteConfirmId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default TemplateGallery;
