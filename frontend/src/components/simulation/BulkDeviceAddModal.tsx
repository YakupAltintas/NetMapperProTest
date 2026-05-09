import React, { useMemo, useState } from 'react';
import { X, Layers, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { SimDevice } from '../../types/simulation';
import {
  DEVICE_PRESETS,
  PRESET_CATEGORIES,
  BULK_DEVICE_MAX,
  createBulkDevicesFromPresets,
  listAssignableIps,
  validateIp,
} from '../../data/devicePresets';
import { getDeviceIcon } from '../../utils/deviceHelpers';

interface Props {
  defaultSubnet: string;
  networkSubnets: string[];
  existingIps: string[];
  onAdd: (devices: SimDevice[]) => void;
  onClose: () => void;
}

const BulkDeviceAddModal: React.FC<Props> = ({
  defaultSubnet,
  networkSubnets,
  existingIps,
  onAdd,
  onClose,
}) => {
  const [subnet, setSubnet] = useState(defaultSubnet);
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [count, setCount] = useState(10);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [category, setCategory] = useState<string>('network');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const ipRange = useMemo(() => {
    const start = rangeStart.trim();
    const end = rangeEnd.trim();
    if (!start && !end) return undefined;
    return { start: start || undefined, end: end || undefined };
  }, [rangeStart, rangeEnd]);

  const availableCount = useMemo(() => {
    return listAssignableIps(subnet, ipRange, existingIps).length;
  }, [subnet, ipRange, existingIps]);

  const presetsInCategory = useMemo(
    () => DEVICE_PRESETS.filter(p => p.category === category),
    [category],
  );

  const togglePreset = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSubmitError(null);
  };

  const handleSubmit = () => {
    setSubmitError(null);
    const rangeErr: string[] = [];
    if (rangeStart.trim() && !validateIp(rangeStart.trim())) rangeErr.push('Başlangıç IP geçersiz');
    if (rangeEnd.trim() && !validateIp(rangeEnd.trim())) rangeErr.push('Bitiş IP geçersiz');
    if (rangeErr.length) {
      setSubmitError(rangeErr.join(' · '));
      return;
    }

    const { devices, error } = createBulkDevicesFromPresets({
      presetIds: Array.from(selected),
      count,
      subnet: subnet.trim(),
      existingIps,
      ipRange,
    });
    if (error || devices.length === 0) {
      setSubmitError(error || 'Cihaz oluşturulamadı');
      return;
    }
    onAdd(devices);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="bg-slate-950 border border-slate-700/50 rounded-2xl shadow-2xl w-[760px] max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/60">
          <div className="flex items-center gap-3">
            <Layers className="text-cyan-400" size={22} />
            <div>
              <h3 className="text-lg font-bold text-white">Çoklu cihaz ekle</h3>
              <p className="text-xs text-slate-500">
                Alt ağ ve IP aralığı verin; şablonları seçin — hostname, MAC, servisler ve metrikler otomatik üretilir.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">
                Alt ağ (CIDR)
              </label>
              <input
                value={subnet}
                onChange={e => setSubnet(e.target.value)}
                placeholder="192.168.1.0/24"
                className="w-full bg-slate-900/80 border border-slate-700/60 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50"
              />
              {networkSubnets.length > 1 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {networkSubnets.map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSubnet(s)}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 hover:text-cyan-400 border border-slate-700/50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">
                Cihaz sayısı
              </label>
              <input
                type="number"
                min={1}
                max={BULK_DEVICE_MAX}
                value={count}
                onChange={e => setCount(Math.max(1, Math.min(BULK_DEVICE_MAX, Number(e.target.value) || 1)))}
                className="w-full bg-slate-900/80 border border-slate-700/60 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50"
              />
              <p className="text-[10px] text-slate-500 mt-1.5">
                Maks. {BULK_DEVICE_MAX} · Boş IP:{' '}
                <span className={availableCount < count ? 'text-amber-400' : 'text-emerald-400'}>
                  {availableCount}
                </span>
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">
              IP aralığı (isteğe bağlı)
            </label>
            <div className="flex items-center gap-2">
              <input
                value={rangeStart}
                onChange={e => setRangeStart(e.target.value)}
                placeholder="İlk IP (ör. 192.168.1.100)"
                className="flex-1 bg-slate-900/80 border border-slate-700/60 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50"
              />
              <span className="text-slate-500 text-xs">—</span>
              <input
                value={rangeEnd}
                onChange={e => setRangeEnd(e.target.value)}
                placeholder="Son IP (ör. 192.168.1.200)"
                className="flex-1 bg-slate-900/80 border border-slate-700/60 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-cyan-500/50"
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Boş bırakırsanız alt ağdaki tüm kullanılabilir adresler kullanılır (mevcut cihazlar hariç).
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-2">
              Cihaz şablonları (çoklu seçim)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {PRESET_CATEGORIES.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`text-[10px] px-2.5 py-1 rounded-lg border transition-colors ${
                    category === c.id
                      ? 'bg-cyan-600/20 border-cyan-500/40 text-cyan-300'
                      : 'bg-slate-900/50 border-slate-700/50 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-1">
              {presetsInCategory.map(p => {
                const on = selected.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePreset(p.id)}
                    className={`flex items-start gap-2 text-left p-2.5 rounded-xl border transition-all ${
                      on
                        ? 'bg-cyan-950/40 border-cyan-500/40 ring-1 ring-cyan-500/20'
                        : 'bg-slate-900/40 border-slate-700/40 hover:border-slate-600'
                    }`}
                  >
                    <span className="shrink-0 mt-0.5 scale-90">{getDeviceIcon(p.device_type)}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-white truncate">{p.name}</span>
                      <span className="block text-[10px] text-slate-500 line-clamp-2">{p.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              Birden fazla şablon seçtiğinizde cihazlar sırayla döngüsel atanır (ör. Linux, Switch, Linux, …).
            </p>
          </div>

          {submitError && (
            <div className="flex items-start gap-2 text-amber-400 text-xs bg-amber-950/30 border border-amber-800/40 rounded-lg px-3 py-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-800/60 bg-slate-950/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selected.size === 0}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {count} cihaz ekle
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default BulkDeviceAddModal;
