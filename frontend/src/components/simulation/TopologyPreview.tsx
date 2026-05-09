import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import ReactFlow, {
  Node, Edge, Controls, Background, MiniMap,
  useNodesState, useEdgesState, BackgroundVariant, NodeMouseHandler,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  X, Cpu, HardDrive, Clock, Wifi, RefreshCw, LayoutGrid, CircleDot,
  Share2, Layers, Building2, Globe, Shield, Server, Monitor, Radio,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSimulation } from '../../context/SimulationContext';
import { SimDevice, SimConnection } from '../../types/simulation';
import { getDeviceIcon } from '../../utils/deviceHelpers';

/* ─── Layer definitions (institutional hierarchy) ─── */
interface LayerDef {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;       // border / accent color
  bgColor: string;     // background fill
  textColor: string;
  deviceTypes: string[];
  order: number;
}

const LAYER_DEFS: LayerDef[] = [
  {
    id: 'wan', label: '🌐 Internet / WAN', order: 0,
    icon: <Globe size={14} />, color: '#6366f1', bgColor: 'rgba(99,102,241,0.06)',
    textColor: '#a5b4fc',
    deviceTypes: ['router'],
  },
  {
    id: 'security', label: '🔒 Güvenlik Katmanı', order: 1,
    icon: <Shield size={14} />, color: '#f43f5e', bgColor: 'rgba(244,63,94,0.06)',
    textColor: '#fda4af',
    deviceTypes: ['firewall', 'load-balancer'],
  },
  {
    id: 'core', label: '📡 Core Altyapı', order: 2,
    icon: <Radio size={14} />, color: '#06b6d4', bgColor: 'rgba(6,182,212,0.06)',
    textColor: '#67e8f9',
    deviceTypes: ['switch'],
  },
  {
    id: 'distribution', label: '📶 Dağıtım Katmanı', order: 3,
    icon: <Wifi size={14} />, color: '#8b5cf6', bgColor: 'rgba(139,92,246,0.06)',
    textColor: '#c4b5fd',
    deviceTypes: ['access-point'],
  },
  {
    id: 'servers', label: '🖥️ Sunucu Odası', order: 4,
    icon: <Server size={14} />, color: '#10b981', bgColor: 'rgba(16,185,129,0.06)',
    textColor: '#6ee7b7',
    deviceTypes: ['server', 'storage'],
  },
  {
    id: 'endpoints', label: '💻 Son Kullanıcılar', order: 5,
    icon: <Monitor size={14} />, color: '#3b82f6', bgColor: 'rgba(59,130,246,0.06)',
    textColor: '#93c5fd',
    deviceTypes: ['desktop', 'laptop', 'mobile'],
  },
  {
    id: 'auxiliary', label: '🖨️ Yardımcı Cihazlar', order: 6,
    icon: <Building2 size={14} />, color: '#f59e0b', bgColor: 'rgba(245,158,11,0.06)',
    textColor: '#fcd34d',
    deviceTypes: ['printer', 'camera', 'iot-sensor'],
  },
];

function getLayerForDevice(deviceType: string): LayerDef {
  return LAYER_DEFS.find(l => l.deviceTypes.includes(deviceType))
    || LAYER_DEFS[LAYER_DEFS.length - 1]; // fallback to auxiliary
}

/* ─── Layout algorithms ─── */
type LayoutAlgorithm = 'institutional' | 'grid' | 'circular' | 'hierarchical';

const GROUP_HEADER_HEIGHT = 44;
const NODE_WIDTH = 150;
const NODE_HEIGHT = 90;
const LAYER_H_PADDING = 30;
const LAYER_V_GAP = 30;
const DEVICE_H_GAP = 30;
const DEVICE_V_PADDING = 20;
const CANVAS_LEFT_OFFSET = 80;

interface InstitutionalResult {
  devicePositions: Record<string, { x: number; y: number; parentNode?: string }>;
  groupNodes: {
    id: string;
    label: string;
    color: string;
    bgColor: string;
    textColor: string;
    position: { x: number; y: number };
    width: number;
    height: number;
    deviceCount: number;
    icon: React.ReactNode;
  }[];
}

function computeInstitutionalLayout(devices: SimDevice[]): InstitutionalResult {
  // Group devices by layer
  const grouped: Record<string, SimDevice[]> = {};
  devices.forEach(d => {
    const layer = getLayerForDevice(d.device_type);
    if (!grouped[layer.id]) grouped[layer.id] = [];
    grouped[layer.id].push(d);
  });

  const sortedLayers = LAYER_DEFS
    .filter(l => grouped[l.id] && grouped[l.id].length > 0)
    .sort((a, b) => a.order - b.order);

  const devicePositions: Record<string, { x: number; y: number; parentNode?: string }> = {};
  const groupNodes: InstitutionalResult['groupNodes'] = [];

  // Compute max layer width for centering
  let maxLayerWidth = 0;
  sortedLayers.forEach(layer => {
    const count = grouped[layer.id].length;
    const layerContentWidth = count * NODE_WIDTH + (count - 1) * DEVICE_H_GAP + LAYER_H_PADDING * 2;
    if (layerContentWidth > maxLayerWidth) maxLayerWidth = layerContentWidth;
  });
  maxLayerWidth = Math.max(maxLayerWidth, 500);

  let currentY = 20;

  sortedLayers.forEach(layer => {
    const devs = grouped[layer.id];
    const count = devs.length;

    // Calculate group box dimensions
    const contentWidth = count * NODE_WIDTH + (count - 1) * DEVICE_H_GAP;
    const groupWidth = Math.max(contentWidth + LAYER_H_PADDING * 2, maxLayerWidth);
    const groupHeight = GROUP_HEADER_HEIGHT + NODE_HEIGHT + DEVICE_V_PADDING * 2;

    const groupX = CANVAS_LEFT_OFFSET;
    const groupY = currentY;

    const groupId = `group-${layer.id}`;

    groupNodes.push({
      id: groupId,
      label: layer.label,
      color: layer.color,
      bgColor: layer.bgColor,
      textColor: layer.textColor,
      position: { x: groupX, y: groupY },
      width: groupWidth,
      height: groupHeight,
      deviceCount: count,
      icon: layer.icon,
    });

    // Position devices within the group — centered horizontally
    const startX = (groupWidth - contentWidth) / 2;
    devs.forEach((d, i) => {
      devicePositions[d.id] = {
        x: startX + i * (NODE_WIDTH + DEVICE_H_GAP),
        y: GROUP_HEADER_HEIGHT + DEVICE_V_PADDING,
        parentNode: groupId,
      };
    });

    currentY += groupHeight + LAYER_V_GAP;
  });

  return { devicePositions, groupNodes };
}

function applyFlatLayout(devices: SimDevice[], algorithm: 'grid' | 'circular' | 'hierarchical'): SimDevice[] {
  if (devices.length === 0) return devices;
  const copy = devices.map(d => ({ ...d, position: { ...d.position } }));

  if (algorithm === 'grid') {
    const cols = Math.ceil(Math.sqrt(copy.length));
    copy.forEach((d, i) => {
      d.position = { x: 100 + (i % cols) * 200, y: 80 + Math.floor(i / cols) * 160 };
    });
  } else if (algorithm === 'circular') {
    const cx = 400, cy = 350;
    const radius = Math.max(150, copy.length * 30);
    copy.forEach((d, i) => {
      const angle = (2 * Math.PI * i) / copy.length - Math.PI / 2;
      d.position = { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
    });
  } else if (algorithm === 'hierarchical') {
    const layers: Record<string, number> = {
      router: 0, firewall: 1, switch: 2, 'load-balancer': 1,
      'access-point': 3, server: 3, storage: 3,
      desktop: 4, laptop: 4, mobile: 4,
      printer: 5, camera: 5, 'iot-sensor': 5,
    };
    const grouped: Record<number, SimDevice[]> = {};
    copy.forEach(d => {
      const layer = layers[d.device_type] ?? 4;
      if (!grouped[layer]) grouped[layer] = [];
      grouped[layer].push(d);
    });
    const sortedLayers = Object.keys(grouped).map(Number).sort((a, b) => a - b);
    sortedLayers.forEach((layer, layerIdx) => {
      const devs = grouped[layer];
      const totalWidth = devs.length * 180;
      const startX = Math.max(50, 450 - totalWidth / 2);
      devs.forEach((d, i) => {
        d.position = { x: startX + i * 180, y: 50 + layerIdx * 140 };
      });
    });
  }

  return copy;
}

/* ─── Custom Node Components ─── */
const PreviewNode = ({ data }: { data: any }) => {
  const device: SimDevice = data.device;
  const statusColor = device.is_online
    ? 'border-emerald-500/50 shadow-emerald-500/10'
    : 'border-red-500/30 shadow-red-500/5';
  const glowColor = device.is_online ? 'group-hover:shadow-emerald-500/20' : '';

  return (
    <div className={`group px-3 py-2.5 rounded-xl border-2 backdrop-blur-sm min-w-[130px] text-center bg-slate-900/90 ${statusColor} transition-all duration-300 hover:scale-105 ${glowColor} hover:shadow-lg cursor-pointer`}>
      <div className="flex items-center gap-2 justify-center mb-1.5">
        <span className="transform scale-75">{getDeviceIcon(device.device_type)}</span>
        <span className={`w-2.5 h-2.5 rounded-full ${device.is_online ? 'bg-emerald-400 shadow-lg shadow-emerald-400/50 animate-pulse' : 'bg-red-400'}`} />
      </div>
      <div className="text-[11px] font-bold text-white truncate">{device.hostname}</div>
      <div className="text-[9px] text-slate-400 font-mono">{device.ip}</div>
      <div className="flex items-center justify-center gap-2 mt-1.5 text-[8px]">
        <span className="text-cyan-400">CPU {device.cpu_usage}%</span>
        <span className="text-slate-700">|</span>
        <span className="text-blue-400">RAM {device.memory_usage}%</span>
      </div>
      {device.vlan !== undefined && (
        <div className="text-[7px] text-violet-400 mt-1">VLAN {device.vlan}</div>
      )}
    </div>
  );
};

const GroupNode = ({ data }: { data: any }) => {
  return (
    <div
      className="rounded-2xl overflow-hidden pointer-events-none"
      style={{
        width: data.width,
        height: data.height,
        background: data.bgColor,
        border: `1.5px solid ${data.color}30`,
        boxShadow: `0 0 30px ${data.color}08, inset 0 1px 0 ${data.color}15`,
      }}
    >
      {/* Header bar */}
      <div
        className="flex items-center gap-2 px-4"
        style={{
          height: GROUP_HEADER_HEIGHT,
          background: `linear-gradient(90deg, ${data.color}15, transparent)`,
          borderBottom: `1px solid ${data.color}20`,
        }}
      >
        <span style={{ color: data.textColor }}>{data.icon}</span>
        <span
          className="text-[11px] font-bold tracking-wide"
          style={{ color: data.textColor }}
        >
          {data.label}
        </span>
        <span
          className="ml-auto text-[9px] font-bold px-2 py-0.5 rounded-full"
          style={{
            background: `${data.color}15`,
            color: data.textColor,
            border: `1px solid ${data.color}30`,
          }}
        >
          {data.deviceCount} cihaz
        </span>
      </div>
    </div>
  );
};

const previewNodeTypes = {
  previewNode: PreviewNode,
  groupNode: GroupNode,
};

/* ─── Edge builder ─── */
function buildEdges(connections: SimConnection[]): Edge[] {
  return connections.map(c => {
    // Color by protocol
    let strokeColor = '#334155'; // default
    let strokeWidth = 2;
    let dashArray: string | undefined;
    let glowFilter = '';

    if (c.protocol === 'fiber') {
      strokeColor = '#8b5cf6';
      strokeWidth = 3;
      glowFilter = 'drop-shadow(0 0 4px rgba(139,92,246,0.5))';
    } else if (c.protocol === 'ethernet') {
      strokeColor = '#06b6d4';
      strokeWidth = 2;
      glowFilter = 'drop-shadow(0 0 3px rgba(6,182,212,0.4))';
    } else if (c.protocol === 'wireless') {
      strokeColor = '#38bdf8';
      strokeWidth = 2;
      dashArray = '6,4';
      glowFilter = 'drop-shadow(0 0 3px rgba(56,189,248,0.4))';
    }

    // Override by status
    if (c.status === 'degraded') {
      strokeColor = '#f59e0b';
      glowFilter = 'drop-shadow(0 0 3px rgba(245,158,11,0.4))';
    } else if (c.status === 'down') {
      strokeColor = '#ef4444';
      strokeWidth = 2;
      dashArray = '5,5';
      glowFilter = '';
    }

    const animated = c.status !== 'down';

    // Label
    const parts: string[] = [];
    if (c.bandwidth) parts.push(c.bandwidth);
    if (c.latency > 1) parts.push(`${c.latency}ms`);
    if ((c.packetLoss ?? 0) > 0) parts.push(`${c.packetLoss}% loss`);
    const labelText = parts.join(' · ');

    return {
      id: c.id,
      source: c.sourceId,
      target: c.targetId,
      type: 'smoothstep',
      animated,
      style: {
        stroke: strokeColor,
        strokeWidth,
        strokeDasharray: dashArray,
        filter: glowFilter,
        opacity: c.status === 'down' ? 0.5 : 0.85,
      },
      label: labelText || undefined,
      labelStyle: { fill: '#94a3b8', fontSize: 9, fontWeight: 600 },
      labelBgStyle: { fill: '#0f172a', fillOpacity: 0.95 },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 6,
    };
  });
}

/* ─── Uptime formatter ─── */
const formatUptime = (seconds: number): string => {
  if (seconds === 0) return 'N/A';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  if (d > 0) return `${d}g ${h}s`;
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}s ${m}dk`;
};

/* ─── Main Component ─── */
const TopologyPreview: React.FC = () => {
  const { network, fluctuateDeviceMetrics, updateDevice } = useSimulation();
  const [selectedDevice, setSelectedDevice] = useState<SimDevice | null>(null);
  const [layout, setLayout] = useState<LayoutAlgorithm>('institutional');
  const isVisibleRef = useRef(true);

  /* Build nodes & edges */
  const flowData = useMemo(() => {
    if (!network || network.devices.length === 0) return { nodes: [], edges: [] };

    if (layout === 'institutional') {
      const { devicePositions, groupNodes } = computeInstitutionalLayout(network.devices);

      // Group nodes first (must come before children)
      const gNodes: Node[] = groupNodes.map(g => ({
        id: g.id,
        type: 'groupNode',
        position: g.position,
        data: {
          label: g.label,
          color: g.color,
          bgColor: g.bgColor,
          textColor: g.textColor,
          width: g.width,
          height: g.height,
          deviceCount: g.deviceCount,
          icon: g.icon,
        },
        style: { width: g.width, height: g.height },
        draggable: false,
        selectable: false,
        connectable: false,
      }));

      // Device nodes (children of groups)
      const dNodes: Node[] = network.devices.map(d => {
        const pos = devicePositions[d.id];
        return {
          id: d.id,
          type: 'previewNode',
          position: pos ? { x: pos.x, y: pos.y } : d.position,
          parentNode: pos?.parentNode,
          extent: 'parent' as const,
          data: { device: d },
        };
      });

      const allNodes = [...gNodes, ...dNodes];
      const edges = buildEdges(network.connections);
      return { nodes: allNodes, edges };

    } else {
      // Flat layouts
      const arranged = applyFlatLayout(network.devices, layout);
      const nodes: Node[] = arranged.map(d => ({
        id: d.id,
        position: d.position,
        data: { device: d },
        type: 'previewNode',
      }));
      const edges = buildEdges(network.connections);
      return { nodes, edges };
    }
  }, [network, layout]);

  const [nodes, setNodes, onNodesChange] = useNodesState(flowData.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(flowData.edges);

  useEffect(() => {
    setNodes(flowData.nodes);
    setEdges(flowData.edges);
  }, [flowData, setNodes, setEdges]);

  // Live metric fluctuation
  useEffect(() => {
    isVisibleRef.current = true;
    const interval = setInterval(() => {
      if (isVisibleRef.current) fluctuateDeviceMetrics();
    }, 5000);
    return () => {
      isVisibleRef.current = false;
      clearInterval(interval);
    };
  }, [fluctuateDeviceMetrics]);

  const onNodeClick: NodeMouseHandler = useCallback((_, node) => {
    if (node.type === 'groupNode') return;
    const dev = network?.devices.find(d => d.id === node.id);
    if (dev) setSelectedDevice(dev);
  }, [network]);

  const handleApplyLayout = useCallback((algo: LayoutAlgorithm) => {
    setLayout(algo);
    if (algo !== 'institutional' && network) {
      const arranged = applyFlatLayout(network.devices, algo);
      arranged.forEach(d => updateDevice(d.id, { position: d.position }));
    }
  }, [network, updateDevice]);

  if (!network || network.devices.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <Wifi size={48} className="text-slate-700 mx-auto" />
          <p className="text-slate-500 text-sm">Topoloji önizleme için cihaz ekleyin.</p>
        </div>
      </div>
    );
  }

  // Connection stats
  const onlineCount = network.devices.filter(d => d.is_online).length;
  const connDown = network.connections.filter(c => c.status === 'down').length;
  const connDegraded = network.connections.filter(c => c.status === 'degraded').length;

  return (
    <div className="h-full flex relative">
      <div className="flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          onPaneClick={() => setSelectedDevice(null)}
          nodeTypes={previewNodeTypes}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          proOptions={{ hideAttribution: true }}
          minZoom={0.2}
          maxZoom={2}
        >
          <Controls className="!bg-slate-900/90 !border-slate-700/50 !rounded-xl [&>button]:!bg-slate-800 [&>button]:!border-slate-700 [&>button]:!text-slate-300 [&>button:hover]:!bg-slate-700" />
          <MiniMap className="!bg-slate-900/90 !border-slate-700/50 !rounded-xl" nodeColor="#0891b2" maskColor="rgba(0,0,0,0.6)" />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
        </ReactFlow>
      </div>

      {/* Stats + Layout Overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-xl border border-slate-700/50 rounded-2xl px-4 py-3 shadow-xl z-10"
      >
        <div className="flex items-center gap-4 text-xs">
          <div className="text-center">
            <div className="text-[9px] text-slate-500 uppercase">Cihaz</div>
            <div className="text-white font-bold">{network.devices.length}</div>
          </div>
          <div className="w-px h-6 bg-slate-700" />
          <div className="text-center">
            <div className="text-[9px] text-slate-500 uppercase">Çevrimiçi</div>
            <div className="text-emerald-400 font-bold">{onlineCount}</div>
          </div>
          <div className="w-px h-6 bg-slate-700" />
          <div className="text-center">
            <div className="text-[9px] text-slate-500 uppercase">Bağlantı</div>
            <div className="text-cyan-400 font-bold">{network.connections.length}</div>
          </div>
          {connDown > 0 && (
            <>
              <div className="w-px h-6 bg-slate-700" />
              <div className="text-center">
                <div className="text-[9px] text-red-400 uppercase">Kopuk</div>
                <div className="text-red-400 font-bold">{connDown}</div>
              </div>
            </>
          )}
          {connDegraded > 0 && (
            <>
              <div className="w-px h-6 bg-slate-700" />
              <div className="text-center">
                <div className="text-[9px] text-amber-400 uppercase">Sorunlu</div>
                <div className="text-amber-400 font-bold">{connDegraded}</div>
              </div>
            </>
          )}
          <div className="w-px h-6 bg-slate-700" />
          <button onClick={fluctuateDeviceMetrics} className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors" title="Metrikleri yenile">
            <RefreshCw size={14} />
          </button>
        </div>
        {/* Layout Buttons */}
        <div className="flex gap-1 mt-2 pt-2 border-t border-slate-800/50">
          {([
            { id: 'institutional' as const, icon: <Building2 size={12} />, label: 'Kurumsal' },
            { id: 'grid' as const, icon: <LayoutGrid size={12} />, label: 'Grid' },
            { id: 'circular' as const, icon: <CircleDot size={12} />, label: 'Dairesel' },
            { id: 'hierarchical' as const, icon: <Share2 size={12} />, label: 'Hiyerarşik' },
          ]).map(l => (
            <button key={l.id} onClick={() => handleApplyLayout(l.id)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[9px] transition-all ${
                layout === l.id ? 'bg-cyan-500/15 text-cyan-400' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
              }`} title={l.label}>
              {l.icon}
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      </motion.div>

      {/* Connection Legend */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="absolute top-4 right-4 bg-slate-900/90 backdrop-blur-xl border border-slate-700/50 rounded-xl px-3 py-2.5 shadow-xl z-10"
      >
        <div className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mb-2">Bağlantı Türleri</div>
        <div className="space-y-1.5">
          {[
            { label: 'Fiber', color: '#8b5cf6', width: 3, dash: false },
            { label: 'Ethernet', color: '#06b6d4', width: 2, dash: false },
            { label: 'Wireless', color: '#38bdf8', width: 2, dash: true },
          ].map(item => (
            <div key={item.label} className="flex items-center gap-2">
              <svg width="28" height="8" className="shrink-0">
                <line
                  x1="2" y1="4" x2="26" y2="4"
                  stroke={item.color}
                  strokeWidth={item.width}
                  strokeDasharray={item.dash ? '4,3' : undefined}
                  style={{ filter: `drop-shadow(0 0 2px ${item.color}60)` }}
                />
              </svg>
              <span className="text-[9px] text-slate-300">{item.label}</span>
            </div>
          ))}
          <div className="border-t border-slate-800/50 pt-1 mt-1 space-y-1">
            {[
              { label: 'Sorunlu', color: '#f59e0b' },
              { label: 'Kopuk', color: '#ef4444', dash: true },
            ].map(item => (
              <div key={item.label} className="flex items-center gap-2">
                <svg width="28" height="8" className="shrink-0">
                  <line
                    x1="2" y1="4" x2="26" y2="4"
                    stroke={item.color}
                    strokeWidth={2}
                    strokeDasharray={(item as any).dash ? '4,3' : undefined}
                  />
                </svg>
                <span className="text-[9px] text-slate-400">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* VLAN Legend */}
        {network.vlans && network.vlans.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-800/50">
            <div className="flex items-center gap-1.5 mb-1.5">
              <Layers size={10} className="text-violet-400" />
              <span className="text-[9px] text-slate-400 font-bold uppercase">VLAN'lar</span>
            </div>
            {network.vlans.map(v => (
              <div key={v.id} className="flex items-center gap-2 text-[9px] py-0.5">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: v.color }} />
                <span className="text-slate-300">VLAN {v.id}: {v.name}</span>
                <span className="text-slate-600">({v.deviceIds.length})</span>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Device Detail Panel */}
      <AnimatePresence>
        {selectedDevice && (
          <motion.div
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="w-80 bg-slate-950/95 backdrop-blur-xl border-l border-slate-700/50 flex flex-col overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800"
          >
            <div className="p-5 border-b border-slate-800/50">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  {getDeviceIcon(selectedDevice.device_type)}
                  <span className={`w-2.5 h-2.5 rounded-full ${selectedDevice.is_online ? 'bg-emerald-400' : 'bg-red-400'}`} />
                </div>
                <button onClick={() => setSelectedDevice(null)} className="p-1.5 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                  <X size={16} />
                </button>
              </div>
              <h4 className="text-lg font-bold text-white">{selectedDevice.hostname}</h4>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{selectedDevice.ip}</p>
              <div className="mt-2">
                <span
                  className="text-[8px] font-bold px-2 py-0.5 rounded-md"
                  style={{
                    background: `${getLayerForDevice(selectedDevice.device_type).color}15`,
                    color: getLayerForDevice(selectedDevice.device_type).textColor,
                    border: `1px solid ${getLayerForDevice(selectedDevice.device_type).color}30`,
                  }}
                >
                  {getLayerForDevice(selectedDevice.device_type).label}
                </span>
              </div>
            </div>

            <div className="p-5 space-y-5 flex-1">
              <div className="space-y-2">
                {[
                  { label: 'Vendor', value: selectedDevice.vendor },
                  { label: 'OS', value: selectedDevice.os_family },
                  { label: 'Tip', value: selectedDevice.device_type },
                  { label: 'MAC', value: selectedDevice.mac },
                  { label: 'Subnet', value: selectedDevice.subnet },
                  { label: 'SNMP', value: selectedDevice.snmp.community || '—' },
                  ...(selectedDevice.vlan !== undefined ? [{ label: 'VLAN', value: String(selectedDevice.vlan) }] : []),
                ].map(row => (
                  <div key={row.label} className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">{row.label}</span>
                    <span className="text-white font-mono">{row.value}</span>
                  </div>
                ))}
              </div>

              {/* Connected devices */}
              {(() => {
                const connectedIds = new Set<string>();
                network?.connections.forEach(c => {
                  if (c.sourceId === selectedDevice.id) connectedIds.add(c.targetId);
                  if (c.targetId === selectedDevice.id) connectedIds.add(c.sourceId);
                });
                const connectedDevices = network?.devices.filter(d => connectedIds.has(d.id)) || [];
                if (connectedDevices.length === 0) return null;
                return (
                  <div>
                    <h5 className="text-[10px] font-bold text-cyan-400 uppercase tracking-wider mb-3">
                      Bağlı Cihazlar ({connectedDevices.length})
                    </h5>
                    <div className="space-y-1">
                      {connectedDevices.map(cd => {
                        const conn = network?.connections.find(
                          c => (c.sourceId === selectedDevice.id && c.targetId === cd.id) ||
                               (c.targetId === selectedDevice.id && c.sourceId === cd.id)
                        );
                        return (
                          <div key={cd.id} className="flex items-center gap-2 text-xs bg-slate-900/50 rounded-lg px-3 py-2 border border-slate-800/30">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cd.is_online ? 'bg-emerald-400' : 'bg-red-400'}`} />
                            <span className="text-white flex-1 truncate">{cd.hostname}</span>
                            {conn && (
                              <span className="text-[8px] text-slate-500">{conn.protocol} · {conn.bandwidth}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div>
                <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Performans</h5>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
                    <div className="flex items-center gap-1.5 mb-2">
                      <Cpu size={12} className="text-cyan-400" />
                      <span className="text-[9px] text-slate-500">CPU</span>
                    </div>
                    <div className="text-xl font-bold text-white">{selectedDevice.cpu_usage}%</div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-500 ${selectedDevice.cpu_usage > 80 ? 'bg-red-500' : selectedDevice.cpu_usage > 60 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                        style={{ width: `${selectedDevice.cpu_usage}%` }} />
                    </div>
                  </div>
                  <div className="bg-slate-900/50 rounded-xl p-3 border border-slate-800/50">
                    <div className="flex items-center gap-1.5 mb-2">
                      <HardDrive size={12} className="text-blue-400" />
                      <span className="text-[9px] text-slate-500">RAM</span>
                    </div>
                    <div className="text-xl font-bold text-white">{selectedDevice.memory_usage}%</div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-500 ${selectedDevice.memory_usage > 80 ? 'bg-red-500' : selectedDevice.memory_usage > 60 ? 'bg-amber-500' : 'bg-blue-500'}`}
                        style={{ width: `${selectedDevice.memory_usage}%` }} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 bg-slate-900/50 rounded-xl p-3 border border-slate-800/50 flex items-center gap-3">
                  <Clock size={14} className="text-emerald-400" />
                  <div>
                    <div className="text-[9px] text-slate-500">Uptime</div>
                    <div className="text-sm font-bold text-white">{formatUptime(selectedDevice.uptime)}</div>
                  </div>
                </div>
              </div>

              {/* Vulnerabilities */}
              {selectedDevice.vulnerabilities && selectedDevice.vulnerabilities.length > 0 && (
                <div>
                  <h5 className="text-[10px] font-bold text-red-400 uppercase tracking-wider mb-3">
                    Güvenlik Açıkları ({selectedDevice.vulnerabilities.length})
                  </h5>
                  <div className="space-y-1.5">
                    {selectedDevice.vulnerabilities.map(v => {
                      const sevColors: Record<string, string> = { critical: 'text-red-400 bg-red-500/10', high: 'text-orange-400 bg-orange-500/10', medium: 'text-amber-400 bg-amber-500/10', low: 'text-blue-400 bg-blue-500/10', info: 'text-slate-400 bg-slate-500/10' };
                      return (
                        <div key={v.id} className="bg-slate-900/50 rounded-lg px-3 py-2 border border-slate-800/30">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded ${sevColors[v.severity]}`}>{v.severity.toUpperCase()}</span>
                            <span className="text-[9px] text-slate-400 font-mono">{v.cve}</span>
                          </div>
                          <div className="text-[10px] text-white">{v.title}</div>
                          <div className="text-[9px] text-slate-500 mt-0.5">CVSS: {v.cvss}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedDevice.services.length > 0 && (
                <div>
                  <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">
                    Servisler ({selectedDevice.services.length})
                  </h5>
                  <div className="space-y-1">
                    {selectedDevice.services.map((svc, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs bg-slate-900/50 rounded-lg px-3 py-1.5 border border-slate-800/30">
                        <span className="text-emerald-400 font-bold w-12 font-mono">{svc.port}</span>
                        <span className="text-slate-500 w-8">{svc.protocol}</span>
                        <span className="text-white flex-1">{svc.service_name}</span>
                        {svc.version && <span className="text-slate-600 text-[10px]">{svc.version}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default TopologyPreview;
