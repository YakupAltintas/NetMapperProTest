import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
  Node,
  Edge,
  NodeMouseHandler,
} from 'reactflow';
import 'reactflow/dist/style.css';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { Radar, Search, Filter, ChevronDown, ChevronUp } from 'lucide-react';
import { API_ENDPOINTS } from '../../config';
import { getDeviceIcon, determineDeviceType } from '../../utils/deviceHelpers';
import { Device } from '../../types/network';
import CustomNode from './CustomNode';
import TopologyLegend from './TopologyLegend';

interface TopologyMapProps {
  onNodeClick?: NodeMouseHandler;
  onPaneClick?: (event: React.MouseEvent) => void;
  refreshTrigger?: number;
  setNodesExport?: (nodes: Node[]) => void;
  setEdgesExport?: (edges: Edge[]) => void;
  reactFlowWrapper?: React.RefObject<HTMLDivElement | null>;
  onStartDiscovery?: () => void;
  selectedNode?: Device | null;
  hiddenIps?: string[];
  onVisibleDeviceCountChange?: (count: number) => void;
  onStatsChange?: (stats: { online: number; offline: number; edges: number; backbone: number }) => void;
}

interface TrafficPacket {
  src: string;
  dst: string;
}

const nodeTypes = { custom: CustomNode };

const TopologyMap: React.FC<TopologyMapProps> = ({
  onNodeClick,
  onPaneClick,
  refreshTrigger,
  setNodesExport,
  setEdgesExport,
  reactFlowWrapper,
  onStartDiscovery,
  selectedNode,
  hiddenIps = [],
  onVisibleDeviceCountChange,
  onStatsChange,
}) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const activeTrafficRef = useRef<{ [key: string]: number }>({});

  const [showBackboneOnly, setShowBackboneOnly] = useState<boolean>(false);
  const [hideEndpoints, setHideEndpoints] = useState<boolean>(false);
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);

  const fetchTopology = useCallback(async () => {
    try {
      const devicesRes = await axios.get<Device[]>(API_ENDPOINTS.DEVICES);
      const devices = Array.isArray(devicesRes.data) ? devicesRes.data : [];

      const topoRes = await axios.get(API_ENDPOINTS.TOPOLOGY);
      const links = topoRes.data && Array.isArray(topoRes.data.links) ? topoRes.data.links : [];

      let newNodes: Node[] = [];
      let newEdges: Edge[] = [];

      const groups = {
        network: [] as Node[],
        servers: [] as Node[],
        endpoints: [] as Node[],
      };

      let onlineCount = 0;
      let offlineCount = 0;

      devices.forEach((dev) => {
        if (hiddenIps.includes(dev.ip)) return;

        if (dev.is_online) onlineCount++;
        else offlineCount++;

        const type = determineDeviceType(dev);
        const t = (type || '').toLowerCase();
        const isSwitch = t.includes('switch');
        const isRouter = t.includes('router') || t.includes('gateway');
        const isNetworkCore = isSwitch || isRouter || t.includes('firewall');

        const node: Node = {
          id: dev.ip,
          type: 'custom',
          data: {
            device: dev,
            isCore: isNetworkCore,
            iconElement: getDeviceIcon(type),
            healthScore: undefined,
          },
          position: { x: 0, y: 0 },
          style: { width: 120 },
        };

        newNodes.push(node);

        if (t.includes('router') || t.includes('switch') || t.includes('firewall') || t.includes('gateway') || t.includes('ap') || t.includes('access-point')) {
          groups.network.push(node);
        } else if (t.includes('server') || t.includes('database') || t.includes('storage')) {
          groups.servers.push(node);
        } else {
          groups.endpoints.push(node);
        }
      });

      const previousPositions = new Map(nodes.map((n) => [n.id, n.position]));
      newNodes.forEach((node) => {
        if (previousPositions.has(node.id)) {
          node.position = previousPositions.get(node.id) || { x: 0, y: 0 };
        }
      });

      const layers = [
        { items: groups.network, baseRadius: 300 },
        { items: groups.servers, baseRadius: 520 },
        { items: groups.endpoints, baseRadius: 780 },
      ];

      layers.forEach((layer) => {
        const count = layer.items.length;
        if (count === 0) return;
        const minRadius = (count * 160) / (2 * Math.PI);
        const radius = Math.max(layer.baseRadius, minRadius);

        layer.items.forEach((node, index) => {
          if (previousPositions.has(node.id)) return;
          const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
          node.position = {
            x: radius * Math.cos(angle),
            y: radius * Math.sin(angle),
          };
        });
      });

      const ipToNodeId = new Map<string, string>();
      const hostnameToNodeId = new Map<string, string>();
      newNodes.forEach((n) => {
        const dev: any = n.data?.device;
        if (!dev) return;
        if (dev.ip) ipToNodeId.set(String(dev.ip), n.id);
        if (dev.hostname) hostnameToNodeId.set(String(dev.hostname).toLowerCase(), n.id);
      });

      let backboneCount = 0;

      links.forEach((link: any) => {
        const rawSource = String(link.source || '');
        const rawTarget = String(link.target_name || link.target || '');
        if (!rawSource || !rawTarget) return;

        const sourceId = ipToNodeId.get(rawSource) || hostnameToNodeId.get(rawSource.toLowerCase()) || rawSource;
        const targetId = ipToNodeId.get(rawTarget) || hostnameToNodeId.get(rawTarget.toLowerCase()) || rawTarget;

        const sourceNode = newNodes.find((n) => n.id === sourceId);
        const targetNode = newNodes.find((n) => n.id === targetId);

        if (sourceNode && targetNode) {
          const srcType = determineDeviceType(sourceNode.data.device).toLowerCase();
          const dstType = determineDeviceType(targetNode.data.device).toLowerCase();

          const coreTypes = ['switch', 'router', 'gateway', 'firewall'];
          const isBackbone = coreTypes.some((c) => srcType.includes(c)) && coreTypes.some((c) => dstType.includes(c));
          if (isBackbone) backboneCount++;

          const protocol = (link.protocol || '').toUpperCase();

          newEdges.push({
            id: `e-${sourceId}-${targetId}-${protocol || 'AUTO'}`,
            source: sourceId,
            target: targetId,
            label: protocol && protocol !== 'UNKNOWN' ? protocol : '',
            type: 'smoothstep',
            animated: true,
            style: isBackbone
              ? {
                  stroke: '#6366f1',
                  strokeWidth: 3,
                  filter: 'drop-shadow(0 0 6px rgba(99,102,241,0.7))',
                  opacity: 0.9,
                }
              : {
                  stroke: '#06b6d4',
                  strokeWidth: 2,
                  filter: 'drop-shadow(0 0 3px rgba(6,182,212,0.5))',
                  opacity: 0.75,
                },
            markerEnd: { type: MarkerType.ArrowClosed, color: isBackbone ? '#818cf8' : '#06b6d4' },
            data: { type: 'topology', backbone: isBackbone, protocol },
          });
        }
      });

      if (showBackboneOnly) {
        newEdges = newEdges.filter((e) => e.data?.backbone);
      }
      if (hideEndpoints) {
        const backboneNodeIds = new Set<string>();
        newEdges.forEach((e) => {
          backboneNodeIds.add(e.source);
          backboneNodeIds.add(e.target);
        });
        newNodes = newNodes.filter((n) => backboneNodeIds.has(n.id));
      }

      setNodes(newNodes);
      setEdges(newEdges);
      if (setNodesExport) setNodesExport(newNodes);
      if (setEdgesExport) setEdgesExport(newEdges);
      if (onVisibleDeviceCountChange) onVisibleDeviceCountChange(newNodes.length);
      if (onStatsChange) onStatsChange({ online: onlineCount, offline: offlineCount, edges: newEdges.length, backbone: backboneCount });
    } catch (e) {
      console.error('Topoloji hatası:', e);
    } finally {
      setIsLoading(false);
    }
  }, [setNodes, setEdges, setNodesExport, setEdgesExport, selectedNode, showBackboneOnly, hideEndpoints, hiddenIps, onVisibleDeviceCountChange, onStatsChange, nodes]);

  useEffect(() => {
    fetchTopology();
    const interval = setInterval(fetchTopology, 10000);
    return () => clearInterval(interval);
  }, [fetchTopology, refreshTrigger]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    let ws: WebSocket | null = null;
    let intervalId: number | null = null;

    try {
      ws = new WebSocket(`${API_ENDPOINTS.TRAFFIC_WS}?token=${token}`);
    } catch {
      return;
    }

    ws.onmessage = (event) => {
      try {
        const packet: TrafficPacket = JSON.parse(event.data);
        const now = Date.now();
        if (packet.src) activeTrafficRef.current[packet.src] = now;
        if (packet.dst) activeTrafficRef.current[packet.dst] = now;
      } catch { /* ignore */ }
    };

    ws.onerror = () => {};

    intervalId = window.setInterval(() => {
      const now = Date.now();
      setEdges((currentEdges) => {
        let needsUpdate = false;
        const updated = currentEdges.map((edge) => {
          const srcActive = activeTrafficRef.current[edge.source] || 0;
          const dstActive = activeTrafficRef.current[edge.target] || 0;
          const isActive = now - srcActive < 2000 && now - dstActive < 2000;
          if (isActive !== edge.animated) needsUpdate = true;
          return isActive
            ? { ...edge, animated: true, style: { ...edge.style, opacity: 1 } }
            : { ...edge, animated: edge.data?.type === 'topology', style: { ...(edge.style || {}), opacity: edge.data?.type === 'topology' ? 0.75 : 0.3 } };
        });
        return needsUpdate ? updated : currentEdges;
      });
    }, 1000);

    return () => {
      if (ws) try { ws.close(); } catch { /* ignore */ }
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [setEdges]);

  return (
    <div className="flex-1 h-full relative" ref={reactFlowWrapper}>
      {/* Filter Panel */}
      <div className="absolute top-20 left-4 z-20">
        <motion.div
          layout
          className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/60 rounded-2xl shadow-2xl overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setIsFilterOpen((prev) => !prev)}
            className="flex items-center justify-between gap-2 w-full px-4 py-2.5 text-xs text-slate-200 hover:bg-slate-800/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Filter size={13} className="text-cyan-400" />
              <span className="font-semibold">Filtre</span>
            </div>
            {isFilterOpen ? <ChevronUp size={12} className="text-slate-500" /> : <ChevronDown size={12} className="text-slate-500" />}
          </button>

          <AnimatePresence>
            {isFilterOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-3 space-y-2.5 border-t border-slate-800/60 pt-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <input
                      type="checkbox"
                      className="accent-cyan-500 w-3.5 h-3.5 rounded"
                      checked={showBackboneOnly}
                      onChange={(e) => setShowBackboneOnly(e.target.checked)}
                    />
                    <span className="text-[11px] text-slate-400 group-hover:text-slate-200 transition-colors">Sadece backbone linkleri</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer group">
                    <input
                      type="checkbox"
                      className="accent-cyan-500 w-3.5 h-3.5 rounded"
                      checked={hideEndpoints}
                      onChange={(e) => setHideEndpoints(e.target.checked)}
                    />
                    <span className="text-[11px] text-slate-400 group-hover:text-slate-200 transition-colors">Uç noktaları gizle</span>
                  </label>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Legend */}
      <TopologyLegend />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center z-30 bg-slate-950/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-4"
          >
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-2 border-slate-700 border-t-cyan-400 animate-spin" />
              <Radar size={24} className="absolute inset-0 m-auto text-cyan-400" />
            </div>
            <p className="text-sm text-slate-400 font-medium">Topoloji yükleniyor...</p>
          </motion.div>
        </div>
      )}

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        fitView
        minZoom={0.05}
        maxZoom={4}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#1e293b" gap={24} size={1} />
        <Controls
          className="!bg-slate-900/80 !backdrop-blur-md !border !border-slate-700/60 !rounded-xl !shadow-xl overflow-hidden [&>button]:!bg-transparent [&>button]:!border-slate-800 [&>button]:!text-slate-400 [&>button:hover]:!bg-slate-800 [&>button:hover]:!text-white [&>button]:!transition-colors"
          showInteractive={false}
        />
        <MiniMap
          nodeColor={(n) => (n.data?.isCore ? '#6366f1' : '#06b6d4')}
          style={{
            background: '#0f172a',
            border: '1px solid rgba(51, 65, 85, 0.6)',
            borderRadius: '12px',
            backdropFilter: 'blur(12px)',
          }}
          maskColor="rgba(15, 23, 42, 0.7)"
        />
      </ReactFlow>

      {/* Empty State */}
      {!isLoading && nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-center p-10 rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 shadow-2xl max-w-md mx-4 relative overflow-hidden group"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-indigo-500/5 group-hover:from-cyan-500/10 group-hover:to-indigo-500/10 transition-all duration-700" />

            <div className="relative z-10 flex flex-col items-center gap-5">
              <motion.div
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                className="w-20 h-20 rounded-2xl bg-slate-800/80 border border-slate-700/50 flex items-center justify-center group-hover:border-cyan-500/30 transition-colors duration-300"
              >
                <Search className="w-9 h-9 text-cyan-400" />
              </motion.div>

              <div>
                <h3 className="text-xl font-bold text-white mb-2">Henüz Cihaz Bulunamadı</h3>
                <p className="text-slate-400 text-sm leading-relaxed">
                  Ağ haritanız boş görünüyor. Cihazları keşfetmek için yeni bir tarama başlatın.
                </p>
              </div>

              {onStartDiscovery && (
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onStartDiscovery}
                  className="px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-cyan-500 text-white rounded-xl font-medium shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 transition-shadow flex items-center gap-2"
                >
                  <Radar size={18} />
                  Tarama Başlat
                </motion.button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default TopologyMap;
