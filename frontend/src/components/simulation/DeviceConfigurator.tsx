import React, { useState } from 'react';
import { X, Plus, Trash2, ChevronDown, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { SimDevice, SimService } from '../../types/simulation';
import { DEVICE_PRESETS, PRESET_CATEGORIES, createDeviceFromPreset, generateMac, generateIpInSubnet, validateIp, validateMac } from '../../data/devicePresets';
import { getDeviceIcon } from '../../utils/deviceHelpers';

interface Props {
  device: SimDevice | null;
  subnet: string;
  existingIps: string[];
  onSave: (device: SimDevice) => void;
  onClose: () => void;
}

const DeviceConfigurator: React.FC<Props> = ({ device, subnet, existingIps, onSave, onClose }) => {
  const isEditing = !!device;
  const [activeTab, setActiveTab] = useState<'preset' | 'manual'>(isEditing ? 'manual' : 'preset');
  const [selectedPresetCategory, setSelectedPresetCategory] = useState<string>('network');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState<SimDevice>(() => {
    if (device) return { ...device };
    return {
      id: `sim-dev-${Date.now()}`,
      ip: generateIpInSubnet(subnet, existingIps),
      mac: generateMac(),
      hostname: '',
      vendor: '',
      os_family: '',
      device_type: 'desktop',
      is_online: true,
      services: [],
      snmp: { community: 'public', version: 'v2c' },
      position: { x: 100 + Math.random() * 400, y: 100 + Math.random() * 300 },
      subnet,
      cpu_usage: 20,
      memory_usage: 40,
      uptime: 86400,
      interface_count: 2,
    };
  });

  const [newService, setNewService] = useState<Partial<SimService>>({ port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' });

  const update = <K extends keyof SimDevice>(key: K, val: SimDevice[K]) => {
    setForm(prev => ({ ...prev, [key]: val }));
    if (errors[key]) setErrors(prev => { const n = { ...prev }; delete n[key]; return n; });
  };

  const handlePresetSelect = (presetId: string) => {
    const preset = DEVICE_PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    const dev = createDeviceFromPreset(preset, subnet, existingIps);
    dev.position = { x: 100 + Math.random() * 400, y: 100 + Math.random() * 300 };
    setForm(dev);
    setErrors({});
    setActiveTab('manual');
  };

  const addService = () => {
    if (!newService.port || !newService.service_name) return;
    const svc: SimService = {
      port: newService.port!,
      protocol: (newService.protocol as 'tcp' | 'udp') || 'tcp',
      service_name: newService.service_name!,
      version: newService.version,
      state: 'open',
    };
    update('services', [...form.services, svc]);
    setNewService({ port: 0, protocol: 'tcp', service_name: '', state: 'open' });
  };

  const removeService = (idx: number) => {
    update('services', form.services.filter((_, i) => i !== idx));
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.hostname.trim()) errs.hostname = 'Hostname gerekli';
    if (!form.ip.trim()) errs.ip = 'IP adresi gerekli';
    else if (!validateIp(form.ip)) errs.ip = 'Geçersiz IP adresi formatı (ör: 192.168.1.10)';
    else if (!isEditing && existingIps.includes(form.ip)) errs.ip = 'Bu IP adresi zaten kullanılıyor';
    else if (isEditing && form.ip !== device!.ip && existingIps.includes(form.ip)) errs.ip = 'Bu IP adresi zaten kullanılıyor';

    if (form.mac && !validateMac(form.mac)) errs.mac = 'Geçersiz MAC adresi formatı (ör: AA:BB:CC:DD:EE:FF)';

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = () => {
    if (!validate()) return;
    onSave(form);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="bg-slate-950 border border-slate-700/50 rounded-2xl shadow-2xl w-[720px] max-h-[85vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/60">
          <div className="flex items-center gap-3">
            {getDeviceIcon(form.device_type)}
            <div>
              <h3 className="text-lg font-bold text-white">{isEditing ? 'Cihazı Düzenle' : 'Yeni Cihaz'}</h3>
              <p className="text-xs text-slate-500">{isEditing ? form.hostname : 'Preset seçin veya elle yapılandırın'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        {!isEditing && (
          <div className="flex gap-1 px-6 pt-4">
            {[
              { id: 'preset' as const, label: 'Hazır Preset' },
              { id: 'manual' as const, label: 'Manuel Yapılandırma' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-xs font-medium rounded-lg transition-all ${
                  activeTab === tab.id
                    ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin scrollbar-thumb-slate-800">
          {activeTab === 'preset' && !isEditing ? (
            <div className="space-y-4">
              <div className="flex gap-2 flex-wrap">
                {PRESET_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedPresetCategory(cat.id)}
                    className={`px-3 py-1.5 text-[11px] font-medium rounded-lg border transition-all ${
                      selectedPresetCategory === cat.id
                        ? `bg-slate-800 border-slate-600 ${cat.color}`
                        : 'bg-slate-900/50 border-slate-800/50 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {DEVICE_PRESETS.filter(p => p.category === selectedPresetCategory).map(preset => (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset.id)}
                    className="text-left p-4 bg-slate-900/50 hover:bg-slate-800/60 border border-slate-800/50 hover:border-slate-600/50 rounded-xl transition-all group"
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <span className="group-hover:scale-110 transition-transform">{getDeviceIcon(preset.device_type)}</span>
                      <div>
                        <div className="text-sm font-bold text-white">{preset.name}</div>
                        <div className="text-[10px] text-slate-500">{preset.vendor} · {preset.os_family}</div>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed">{preset.description}</p>
                    <div className="flex gap-2 mt-2 text-[9px] text-slate-600">
                      <span>{preset.default_services.length} port</span>
                      <span>·</span>
                      <span>{preset.interface_count} iface</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Basic Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Hostname *</label>
                  <input value={form.hostname} onChange={e => update('hostname', e.target.value)}
                    className={`w-full bg-slate-900/50 border rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50 ${errors.hostname ? 'border-red-500/50' : 'border-slate-700/50'}`} placeholder="SW-CORE-01" />
                  {errors.hostname && <p className="text-red-400 text-[10px] mt-1 flex items-center gap-1"><AlertCircle size={10} />{errors.hostname}</p>}
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">IP Adresi *</label>
                  <input value={form.ip} onChange={e => update('ip', e.target.value)}
                    className={`w-full bg-slate-900/50 border rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 ${errors.ip ? 'border-red-500/50' : 'border-slate-700/50'}`} placeholder="192.168.1.x" />
                  {errors.ip && <p className="text-red-400 text-[10px] mt-1 flex items-center gap-1"><AlertCircle size={10} />{errors.ip}</p>}
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">MAC Adresi</label>
                  <input value={form.mac} onChange={e => update('mac', e.target.value)}
                    className={`w-full bg-slate-900/50 border rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50 ${errors.mac ? 'border-red-500/50' : 'border-slate-700/50'}`} />
                  {errors.mac && <p className="text-red-400 text-[10px] mt-1 flex items-center gap-1"><AlertCircle size={10} />{errors.mac}</p>}
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Cihaz Tipi</label>
                  <div className="relative">
                    <select value={form.device_type} onChange={e => update('device_type', e.target.value)}
                      className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50 appearance-none">
                      {['router','switch','firewall','access-point','server','desktop','laptop','mobile','printer','camera','storage','iot-sensor','load-balancer','vpn'].map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Vendor</label>
                  <input value={form.vendor} onChange={e => update('vendor', e.target.value)}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50" placeholder="Cisco" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">OS Family</label>
                  <input value={form.os_family} onChange={e => update('os_family', e.target.value)}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50" placeholder="IOS" />
                </div>
              </div>

              {/* Status, SNMP, VLAN */}
              <div className="grid grid-cols-4 gap-4">
                <div className="flex items-center gap-3">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Durum</label>
                  <button onClick={() => update('is_online', !form.is_online)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                      form.is_online
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        : 'bg-red-500/15 border-red-500/30 text-red-400'
                    }`}>
                    {form.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}
                  </button>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">SNMP Community</label>
                  <input value={form.snmp.community}
                    onChange={e => update('snmp', { ...form.snmp, community: e.target.value })}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Subnet</label>
                  <input value={form.subnet} onChange={e => update('subnet', e.target.value)}
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50" />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">VLAN ID</label>
                  <input type="number" value={form.vlan ?? ''} onChange={e => update('vlan', e.target.value ? parseInt(e.target.value) : undefined)}
                    placeholder="—"
                    className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50" />
                </div>
              </div>

              {/* Performance Metrics */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3 block">Performans Metrikleri</label>
                <div className="grid grid-cols-4 gap-4">
                  {([
                    { key: 'cpu_usage' as const, label: 'CPU %', color: 'cyan' },
                    { key: 'memory_usage' as const, label: 'RAM %', color: 'blue' },
                    { key: 'uptime' as const, label: 'Uptime (sn)', color: 'emerald' },
                    { key: 'interface_count' as const, label: 'Interface', color: 'purple' },
                  ]).map(m => (
                    <div key={m.key}>
                      <label className="text-[9px] text-slate-600 mb-1 block">{m.label}</label>
                      <input type="number" value={form[m.key]}
                        onChange={e => update(m.key, parseInt(e.target.value) || 0)}
                        className="w-full bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-500/50" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Services */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3 block">
                  Servisler / Portlar ({form.services.length})
                </label>
                <div className="space-y-1.5 mb-3 max-h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
                  {form.services.map((svc, idx) => (
                    <div key={idx} className="flex items-center gap-2 bg-slate-900/50 rounded-lg px-3 py-1.5 text-xs">
                      <span className="text-cyan-400 font-mono font-bold w-12">{svc.port}</span>
                      <span className="text-slate-500 w-8">{svc.protocol}</span>
                      <span className="text-white flex-1">{svc.service_name}</span>
                      {svc.version && <span className="text-slate-500">{svc.version}</span>}
                      <button onClick={() => removeService(idx)} className="text-red-400 hover:text-red-300 transition-colors">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input type="number" placeholder="Port" value={newService.port || ''}
                    onChange={e => setNewService(p => ({ ...p, port: parseInt(e.target.value) || 0 }))}
                    className="w-20 bg-slate-900/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-500/50" />
                  <select value={newService.protocol || 'tcp'}
                    onChange={e => setNewService(p => ({ ...p, protocol: e.target.value as 'tcp' | 'udp' }))}
                    className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none appearance-none">
                    <option value="tcp">TCP</option>
                    <option value="udp">UDP</option>
                  </select>
                  <input placeholder="Servis adı" value={newService.service_name || ''}
                    onChange={e => setNewService(p => ({ ...p, service_name: e.target.value }))}
                    className="flex-1 bg-slate-900/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500/50" />
                  <button onClick={addService}
                    className="p-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 rounded-lg transition-colors">
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-800/60">
          <button onClick={onClose}
            className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
            İptal
          </button>
          {(activeTab === 'manual' || isEditing) && (
            <button onClick={handleSave}
              disabled={!form.hostname || !form.ip}
              className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed active:scale-95">
              {isEditing ? 'Güncelle' : 'Ekle'}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default DeviceConfigurator;
