import React, { useCallback, useMemo, useState, useEffect } from 'react';
import ReactFlow, {
  Node, Edge, Controls, Background, MiniMap,
  useNodesState, useEdgesState, addEdge, Connection,
  NodeMouseHandler, BackgroundVariant,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  Plus, Link2, Trash2, Save, LayoutGrid, Cpu, Copy,
  Search, Undo2, Redo2, Layers,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSimulation } from '../../context/SimulationContext';
import { SimDevice, SimConnection } from '../../types/simulation';
import { getDeviceIcon } from '../../utils/deviceHelpers';
import DeviceConfigurator from './DeviceConfigurator';
import BulkDeviceAddModal from './BulkDeviceAddModal';
import ConnectionManager from './ConnectionManager';
import ConfirmDialog from './ConfirmDialog';

function buildNodes(devices: SimDevice[]): Node[] {
  return devices.map(d => ({
    id: d.id,
    position: d.position,
    data: {
      label: d.hostname,
      device: d,
      icon: d.device_type,
    },
    type: 'simNode',
  }));
}

function buildEdges(connections: SimConnection[]): Edge[] {
  return connections.map(c => ({
    id: c.id,
    source: c.sourceId,
    target: c.targetId,
    animated: c.protocol === 'wireless',
    style: {
      stroke: c.status === 'down' ? '#ef4444' : c.status === 'degraded' ? '#f59e0b' : c.protocol === 'fiber' ? '#8b5cf6' : c.protocol === 'wireless' ? '#38bdf8' : '#475569',
      strokeWidth: c.protocol === 'fiber' ? 3 : 2,
      strokeDasharray: c.status === 'down' ? '5,5' : undefined,
    },
    label: c.bandwidth,
    labelStyle: { fill: '#94a3b8', fontSize: 10, fontWeight: 500 },
    labelBgStyle: { fill: '#0f172a', fillOpacity: 0.9 },
    labelBgPadding: [4, 2] as [number, number],
  }));
}

const SimNodeComponent = ({ data }: { data: any }) => {
  const device: SimDevice = data.device;
  const isSelected = data.isSelected;
  return (
    <div className={`
      px-3 py-2 rounded-xl border backdrop-blur-sm min-w-[120px] text-center cursor-grab active:cursor-grabbing
      transition-all duration-200 hover:scale-105 group
      ${isSelected
        ? 'bg-cyan-900/30 border-cyan-400/60 shadow-lg shadow-cyan-500/20'
        : device.is_online
          ? 'bg-slate-800/80 border-slate-600/50 hover:border-cyan-500/50 hover:shadow-lg hover:shadow-cyan-500/10'
          : 'bg-slate-900/60 border-red-500/30 opacity-60'
      }
    `}>
      <div className="flex items-center gap-2 justify-center mb-1">
        <span className="transform scale-75">{getDeviceIcon(device.device_type)}</span>
        <span className={`w-2 h-2 rounded-full ${device.is_online ? 'bg-emerald-400' : 'bg-red-400'}`} />
      </div>
      <div className="text-[11px] font-bold text-white truncate">{device.hostname}</div>
      <div className="text-[9px] text-slate-400 font-mono">{device.ip}</div>
    </div>
  );
};

const nodeTypes = { simNode: SimNodeComponent };

const NetworkDesigner: React.FC = () => {
  const {
    network, addDevice, addDevicesBulk, updateDevice, removeDevice, cloneDevice,
    addConnection, updateConnection, removeConnection, saveNetwork,
    undo, redo, canUndo, canRedo,
  } = useSimulation();

  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [showBulkDeviceModal, setShowBulkDeviceModal] = useState(false);
  const [showConnectionModal, setShowConnectionModal] = useState(false);
  const [editingDevice, setEditingDevice] = useState<SimDevice | null>(null);
  const [selectedNodes, setSelectedNodes] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'device' | 'multi'; ids: string[] } | null>(null);

  const selectedNode = useMemo(() => {
    if (selectedNodes.size !== 1) return null;
    const id = Array.from(selectedNodes)[0];
    return network?.devices.find(d => d.id === id) ?? null;
  }, [selectedNodes, network]);

  const filteredDevices = useMemo(() => {
    if (!network || !searchQuery.trim()) return network?.devices || [];
    const q = searchQuery.toLowerCase();
    return network.devices.filter(d =>
      d.hostname.toLowerCase().includes(q) ||
      d.ip.includes(q) ||
      d.vendor.toLowerCase().includes(q) ||
      d.device_type.toLowerCase().includes(q)
    );
  }, [network, searchQuery]);

  const initialNodes = useMemo(() => buildNodes(network?.devices || []), [network?.devices]);
  const initialEdges = useMemo(() => buildEdges(network?.connections || []), [network?.connections]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(buildNodes(network?.devices || []));
    setEdges(buildEdges(network?.connections || []));
  }, [network?.devices, network?.connections, setNodes, setEdges]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;

      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) { e.preventDefault(); redo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); redo(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); saveNetwork(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); setShowSearch(prev => !prev); }
      if (e.key === 'Delete' && selectedNodes.size > 0) {
        e.preventDefault();
        setDeleteConfirm({
          type: selectedNodes.size > 1 ? 'multi' : 'device',
          ids: Array.from(selectedNodes),
        });
      }
      if (e.key === 'Escape') {
        setSelectedNodes(new Set());
        setShowSearch(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo, saveNetwork, selectedNodes]);

  const onConnect = useCallback((params: Connection) => {
    if (!params.source || !params.target) return;
    const conn: SimConnection = {
      id: `conn-${Date.now()}`,
      sourceId: params.source,
      targetId: params.target,
      protocol: 'ethernet',
      bandwidth: '1Gbps',
      latency: 1,
      status: 'healthy',
    };
    addConnection(conn);
    setEdges(eds => addEdge({ ...params, id: conn.id, style: { stroke: '#475569', strokeWidth: 2 } }, eds));
  }, [addConnection, setEdges]);

  const onNodeDragStop: NodeMouseHandler = useCallback((_, node) => {
    updateDevice(node.id, { position: { x: node.position.x, y: node.position.y } });
  }, [updateDevice]);

  const onNodeClick: NodeMouseHandler = useCallback((event, node) => {
    const nativeEvent = event as unknown as MouseEvent;
    if (nativeEvent.ctrlKey || nativeEvent.metaKey) {
      setSelectedNodes(prev => {
        const next = new Set(prev);
        if (next.has(node.id)) next.delete(node.id);
        else next.add(node.id);
        return next;
      });
    } else {
      setSelectedNodes(new Set([node.id]));
    }
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodes(new Set());
  }, []);

  const handleAddDevice = useCallback((device: SimDevice) => {
    addDevice(device);
    setShowDeviceModal(false);
  }, [addDevice]);

  const handleEditDevice = useCallback((device: SimDevice) => {
    updateDevice(device.id, device);
    setEditingDevice(null);
    setSelectedNodes(new Set([device.id]));
  }, [updateDevice]);

  const handleDeleteConfirmed = useCallback(() => {
    if (!deleteConfirm) return;
    deleteConfirm.ids.forEach(id => removeDevice(id));
    setSelectedNodes(new Set());
    setDeleteConfirm(null);
  }, [deleteConfirm, removeDevice]);

  const handleAutoLayout = useCallback(() => {
    if (!network) return;
    const devices = network.devices;
    const cols = Math.ceil(Math.sqrt(devices.length));
    devices.forEach((d, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      updateDevice(d.id, { position: { x: 100 + col * 200, y: 80 + row * 160 } });
    });
  }, [network, updateDevice]);

  if (!network) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <Cpu size={48} className="text-slate-700 mx-auto" />
          <p className="text-slate-500 text-sm">Lütfen önce bir ağ oluşturun veya şablon yükleyin.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col relative">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-3 bg-slate-900/50 border-b border-slate-800/50">
        <button onClick={() => { setEditingDevice(null); setShowDeviceModal(true); }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-400 border border-cyan-600/30 rounded-lg text-xs font-medium transition-all">
          <Plus size={14} /> Cihaz Ekle
        </button>
        <button onClick={() => setShowBulkDeviceModal(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600/15 hover:bg-teal-600/25 text-teal-400 border border-teal-600/30 rounded-lg text-xs font-medium transition-all">
          <Layers size={14} /> Çoklu Ekle
        </button>
        <button onClick={() => setShowConnectionModal(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-400 border border-indigo-600/30 rounded-lg text-xs font-medium transition-all">
          <Link2 size={14} /> Bağlantı
        </button>
        <button onClick={handleAutoLayout}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700/30 hover:bg-slate-700/50 text-slate-300 border border-slate-600/30 rounded-lg text-xs font-medium transition-all">
          <LayoutGrid size={14} /> Otomatik Düzen
        </button>

        <div className="w-px h-5 bg-slate-700 mx-1" />

        {/* Undo/Redo */}
        <button onClick={undo} disabled={!canUndo}
          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed" title="Geri Al (Ctrl+Z)">
          <Undo2 size={14} />
        </button>
        <button onClick={redo} disabled={!canRedo}
          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed" title="Yinele (Ctrl+Y)">
          <Redo2 size={14} />
        </button>

        <div className="w-px h-5 bg-slate-700 mx-1" />

        {/* Search Toggle */}
        <button onClick={() => setShowSearch(prev => !prev)}
          className={`p-1.5 rounded-lg transition-all ${showSearch ? 'bg-cyan-500/15 text-cyan-400' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`} title="Ara (Ctrl+F)">
          <Search size={14} />
        </button>

        {showSearch && (
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Cihaz ara (hostname, IP, vendor)..."
            className="bg-slate-900/50 border border-slate-700/50 rounded-lg px-3 py-1 text-xs text-white focus:outline-none focus:border-cyan-500/50 w-52"
            autoFocus
          />
        )}

        {selectedNode && (
          <>
            <div className="w-px h-5 bg-slate-700 mx-1" />
            <button onClick={() => { setEditingDevice(selectedNode); setShowDeviceModal(true); }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/15 hover:bg-amber-600/25 text-amber-400 border border-amber-600/30 rounded-lg text-xs font-medium transition-all">
              Düzenle
            </button>
            <button onClick={() => cloneDevice(selectedNode.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600/15 hover:bg-violet-600/25 text-violet-400 border border-violet-600/30 rounded-lg text-xs font-medium transition-all"
              title="Cihazı Kopyala">
              <Copy size={14} /> Kopyala
            </button>
          </>
        )}

        {selectedNodes.size > 0 && (
          <button onClick={() => setDeleteConfirm({ type: selectedNodes.size > 1 ? 'multi' : 'device', ids: Array.from(selectedNodes) })}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-600/30 rounded-lg text-xs font-medium transition-all">
            <Trash2 size={14} /> Sil{selectedNodes.size > 1 ? ` (${selectedNodes.size})` : ''}
          </button>
        )}

        <div className="flex-1" />
        <button onClick={saveNetwork}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 border border-emerald-600/30 rounded-lg text-xs font-medium transition-all">
          <Save size={14} /> Kaydet
        </button>
        <div className="text-[10px] text-slate-500 px-2">
          {network.devices.length} cihaz · {network.connections.length} bağlantı
          {searchQuery && ` · ${filteredDevices.length} sonuç`}
        </div>
      </div>

      {/* ReactFlow Canvas */}
      <div className="flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          fitView
          snapToGrid
          snapGrid={[20, 20]}
          defaultEdgeOptions={{ type: 'smoothstep' }}
          proOptions={{ hideAttribution: true }}
          multiSelectionKeyCode="Control"
        >
          <Controls className="!bg-slate-900/90 !border-slate-700/50 !rounded-xl [&>button]:!bg-slate-800 [&>button]:!border-slate-700 [&>button]:!text-slate-300 [&>button:hover]:!bg-slate-700" />
          <MiniMap
            className="!bg-slate-900/90 !border-slate-700/50 !rounded-xl"
            nodeColor="#0891b2"
            maskColor="rgba(0,0,0,0.6)"
          />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
        </ReactFlow>
      </div>

      {/* Selected Node Info Bar */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl px-5 py-3 shadow-2xl flex items-center gap-4 z-10"
          >
            <div className="flex items-center gap-2">
              {getDeviceIcon(selectedNode.device_type)}
              <div>
                <div className="text-sm font-bold text-white">{selectedNode.hostname}</div>
                <div className="text-[10px] text-slate-400 font-mono">{selectedNode.ip} · {selectedNode.vendor} · {selectedNode.os_family}</div>
              </div>
            </div>
            <div className="w-px h-8 bg-slate-700" />
            <div className="flex gap-3 text-[10px]">
              <div className="text-center">
                <div className="text-slate-500">CPU</div>
                <div className="text-cyan-400 font-bold">{selectedNode.cpu_usage}%</div>
              </div>
              <div className="text-center">
                <div className="text-slate-500">RAM</div>
                <div className="text-blue-400 font-bold">{selectedNode.memory_usage}%</div>
              </div>
              <div className="text-center">
                <div className="text-slate-500">Portlar</div>
                <div className="text-emerald-400 font-bold">{selectedNode.services.length}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Multi-select info */}
      <AnimatePresence>
        {selectedNodes.size > 1 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-xl border border-cyan-500/30 rounded-2xl px-5 py-3 shadow-2xl z-10"
          >
            <div className="text-sm text-cyan-400 font-bold">{selectedNodes.size} cihaz seçili</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Delete ile toplu silme yapabilirsiniz · Ctrl+Click ile çoklu seçim</div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showBulkDeviceModal && (
          <BulkDeviceAddModal
            defaultSubnet={network.subnets[0] || '192.168.1.0/24'}
            networkSubnets={network.subnets}
            existingIps={network.devices.map(d => d.ip)}
            onAdd={addDevicesBulk}
            onClose={() => setShowBulkDeviceModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Device Configurator Modal */}
      <AnimatePresence>
        {showDeviceModal && (
          <DeviceConfigurator
            device={editingDevice}
            subnet={network.subnets[0] || '192.168.1.0/24'}
            existingIps={network.devices.map(d => d.ip)}
            onSave={editingDevice ? handleEditDevice : handleAddDevice}
            onClose={() => { setShowDeviceModal(false); setEditingDevice(null); }}
          />
        )}
      </AnimatePresence>

      {/* Connection Manager Modal */}
      <AnimatePresence>
        {showConnectionModal && (
          <ConnectionManager
            devices={network.devices}
            connections={network.connections}
            onAdd={addConnection}
            onUpdate={updateConnection}
            onRemove={removeConnection}
            onClose={() => setShowConnectionModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {deleteConfirm && (
          <ConfirmDialog
            title={deleteConfirm.type === 'multi' ? `${deleteConfirm.ids.length} Cihazı Sil` : 'Cihazı Sil'}
            message={
              deleteConfirm.type === 'multi'
                ? `Seçili ${deleteConfirm.ids.length} cihaz ve ilişkili tüm bağlantılar kalıcı olarak silinecektir. Bu işlem geri alınabilir (Ctrl+Z).`
                : `"${selectedNode?.hostname || 'Bu cihaz'}" ve ilişkili tüm bağlantılar silinecektir. Bu işlem geri alınabilir (Ctrl+Z).`
            }
            confirmLabel="Sil"
            onConfirm={handleDeleteConfirmed}
            onCancel={() => setDeleteConfirm(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default NetworkDesigner;
