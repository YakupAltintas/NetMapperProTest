import React, { useState } from 'react';
import { X, Plus, Trash2, Cable, Wifi, Zap, Pencil, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import { SimDevice, SimConnection } from '../../types/simulation';

interface Props {
  devices: SimDevice[];
  connections: SimConnection[];
  onAdd: (connection: SimConnection) => void;
  onUpdate: (id: string, updates: Partial<SimConnection>) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

const protocolIcons: Record<string, React.ReactNode> = {
  ethernet: <Cable size={14} className="text-slate-400" />,
  fiber: <Zap size={14} className="text-violet-400" />,
  wireless: <Wifi size={14} className="text-sky-400" />,
};

const ConnectionManager: React.FC<Props> = ({ devices, connections, onAdd, onUpdate, onRemove, onClose }) => {
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [protocol, setProtocol] = useState<SimConnection['protocol']>('ethernet');
  const [bandwidth, setBandwidth] = useState('1Gbps');
  const [latency, setLatency] = useState(1);
  const [packetLoss, setPacketLoss] = useState(0);
  const [jitter, setJitter] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<SimConnection>>({});

  const handleAdd = () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const exists = connections.some(
      c => (c.sourceId === sourceId && c.targetId === targetId) ||
           (c.sourceId === targetId && c.targetId === sourceId)
    );
    if (exists) return;

    onAdd({
      id: `conn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sourceId,
      targetId,
      protocol,
      bandwidth,
      latency,
      packetLoss: packetLoss > 0 ? packetLoss : undefined,
      jitter: jitter > 0 ? jitter : undefined,
      status: 'healthy',
    });
    setSourceId('');
    setTargetId('');
  };

  const startEdit = (conn: SimConnection) => {
    setEditingId(conn.id);
    setEditForm({
      protocol: conn.protocol,
      bandwidth: conn.bandwidth,
      latency: conn.latency,
      packetLoss: conn.packetLoss ?? 0,
      jitter: conn.jitter ?? 0,
      status: conn.status ?? 'healthy',
    });
  };

  const saveEdit = () => {
    if (editingId) {
      onUpdate(editingId, editForm);
      setEditingId(null);
      setEditForm({});
    }
  };

  const getDeviceName = (id: string) => {
    const dev = devices.find(d => d.id === id);
    return dev ? `${dev.hostname} (${dev.ip})` : id;
  };

  const statusColors: Record<string, string> = {
    healthy: 'text-emerald-400',
    degraded: 'text-amber-400',
    down: 'text-red-400',
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
        onClick={e => e.stopPropagation()}
        className="bg-slate-950 border border-slate-700/50 rounded-2xl shadow-2xl w-[680px] max-h-[80vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/60">
          <div>
            <h3 className="text-lg font-bold text-white">Bağlantı Yöneticisi</h3>
            <p className="text-xs text-slate-500">{connections.length} aktif bağlantı</p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin scrollbar-thumb-slate-800">
          {/* New Connection Form */}
          <div className="space-y-4 bg-slate-900/50 rounded-xl border border-slate-800/50 p-4">
            <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Yeni Bağlantı</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Kaynak Cihaz</label>
                <select value={sourceId} onChange={e => setSourceId(e.target.value)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500/50 appearance-none">
                  <option value="">Seçiniz...</option>
                  {devices.map(d => (
                    <option key={d.id} value={d.id}>{d.hostname} ({d.ip})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Hedef Cihaz</label>
                <select value={targetId} onChange={e => setTargetId(e.target.value)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500/50 appearance-none">
                  <option value="">Seçiniz...</option>
                  {devices.filter(d => d.id !== sourceId).map(d => (
                    <option key={d.id} value={d.id}>{d.hostname} ({d.ip})</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-3">
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Protokol</label>
                <div className="flex gap-1">
                  {(['ethernet', 'fiber', 'wireless'] as const).map(p => (
                    <button key={p} onClick={() => setProtocol(p)}
                      className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[9px] font-medium border transition-all ${
                        protocol === p
                          ? 'bg-slate-800 border-slate-600 text-white'
                          : 'bg-slate-900/50 border-slate-800/50 text-slate-500 hover:text-slate-300'
                      }`}>
                      {protocolIcons[p]}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Bant Genişliği</label>
                <select value={bandwidth} onChange={e => setBandwidth(e.target.value)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-2 text-xs text-white focus:outline-none appearance-none">
                  {['10Mbps', '100Mbps', '1Gbps', '10Gbps', '40Gbps', '100Gbps'].map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Gecikme (ms)</label>
                <input type="number" value={latency} min={0} onChange={e => setLatency(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500/50" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Pkt Loss %</label>
                <input type="number" value={packetLoss} min={0} max={100} step={0.1}
                  onChange={e => setPacketLoss(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500/50" />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 mb-1 block">Jitter (ms)</label>
                <input type="number" value={jitter} min={0} onChange={e => setJitter(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500/50" />
              </div>
            </div>
            <button onClick={handleAdd} disabled={!sourceId || !targetId || sourceId === targetId}
              className="flex items-center gap-1.5 px-4 py-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 border border-cyan-600/30 rounded-lg text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              <Plus size={14} /> Bağlantı Ekle
            </button>
          </div>

          {/* Existing Connections */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Mevcut Bağlantılar</h4>
            {connections.length === 0 ? (
              <div className="text-center py-8 text-slate-600 text-sm">Henüz bağlantı yok.</div>
            ) : (
              connections.map(conn => (
                <div key={conn.id}
                  className="bg-slate-900/50 rounded-xl border border-slate-800/50 px-4 py-3 group hover:border-slate-700/50 transition-colors">
                  {editingId === conn.id ? (
                    <div className="space-y-3">
                      <div className="text-xs text-white font-medium">
                        {getDeviceName(conn.sourceId)} <span className="text-slate-600 mx-2">→</span> {getDeviceName(conn.targetId)}
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        <select value={editForm.protocol} onChange={e => setEditForm(p => ({ ...p, protocol: e.target.value as SimConnection['protocol'] }))}
                          className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white focus:outline-none appearance-none">
                          <option value="ethernet">Ethernet</option>
                          <option value="fiber">Fiber</option>
                          <option value="wireless">Wireless</option>
                        </select>
                        <select value={editForm.bandwidth} onChange={e => setEditForm(p => ({ ...p, bandwidth: e.target.value }))}
                          className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white focus:outline-none appearance-none">
                          {['10Mbps','100Mbps','1Gbps','10Gbps','40Gbps','100Gbps'].map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                        <input type="number" value={editForm.latency} onChange={e => setEditForm(p => ({ ...p, latency: parseInt(e.target.value) || 0 }))}
                          className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white font-mono focus:outline-none" placeholder="ms" />
                        <input type="number" value={editForm.packetLoss ?? 0} step={0.1} onChange={e => setEditForm(p => ({ ...p, packetLoss: parseFloat(e.target.value) || 0 }))}
                          className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white font-mono focus:outline-none" placeholder="loss%" />
                        <select value={editForm.status} onChange={e => setEditForm(p => ({ ...p, status: e.target.value as SimConnection['status'] }))}
                          className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-2 py-1.5 text-[10px] text-white focus:outline-none appearance-none">
                          <option value="healthy">Sağlıklı</option>
                          <option value="degraded">Kötüleşmiş</option>
                          <option value="down">Kesik</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={saveEdit} className="flex items-center gap-1 px-3 py-1 bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 rounded-lg text-[10px] font-medium">
                          <Check size={12} /> Kaydet
                        </button>
                        <button onClick={() => setEditingId(null)} className="px-3 py-1 text-slate-400 text-[10px]">İptal</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      {protocolIcons[conn.protocol]}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-white font-medium truncate">
                          {getDeviceName(conn.sourceId)}
                          <span className="text-slate-600 mx-2">→</span>
                          {getDeviceName(conn.targetId)}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-2">
                          <span>{conn.protocol} · {conn.bandwidth} · {conn.latency}ms</span>
                          {(conn.packetLoss ?? 0) > 0 && <span className="text-amber-400">Loss: {conn.packetLoss}%</span>}
                          {(conn.jitter ?? 0) > 0 && <span className="text-amber-400">Jitter: {conn.jitter}ms</span>}
                          {conn.status && <span className={statusColors[conn.status] || 'text-slate-500'}>● {conn.status}</span>}
                        </div>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => startEdit(conn)} className="p-1.5 text-slate-500 hover:text-cyan-400 transition-colors">
                          <Pencil size={12} />
                        </button>
                        <button onClick={() => onRemove(conn.id)} className="p-1.5 text-slate-600 hover:text-red-400 transition-colors">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ConnectionManager;
