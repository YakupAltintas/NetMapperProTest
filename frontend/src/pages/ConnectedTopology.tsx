import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  MarkerType,
  Node,
  Edge,
} from 'reactflow';
import 'reactflow/dist/style.css';
import axios from 'axios';
import { motion } from 'framer-motion';
import { ArrowLeft, Activity, Cpu, FileSearch, Loader2 } from 'lucide-react';
import { exportTopologyAsProSvg } from '../utils/topologyExport';

import { API_ENDPOINTS } from '../config';
import { useAuth } from '../context/AuthContext';
import { determineDeviceType, getDeviceIcon } from '../utils/deviceHelpers';
import { Device } from '../types/network';
import CustomNode from '../components/topology/CustomNode';

interface SubgraphResponse {
  root: Device;
  neighbors: Device[];
  links: { source: string; target: string; protocol?: string }[];
}

const nodeTypes = { custom: CustomNode };

const ConnectedTopology: React.FC = () => {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [root, setRoot] = useState<Device | null>(null);
  const [neighbors, setNeighbors] = useState<Device[]>([]);
  const [links, setLinks] = useState<{ source: string; target: string; protocol?: string }[]>([]);
  const [rootDetails, setRootDetails] = useState<any | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [isExportingProSvg, setIsExportingProSvg] = useState<boolean>(false);

  useEffect(() => {
    if (!deviceId) return;
    const fetchSubgraph = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await axios.get<SubgraphResponse>(`${API_ENDPOINTS.TOPOLOGY}/subgraph`, {
          params: { device_id: deviceId },
        });
        setRoot(res.data.root);
        setNeighbors(res.data.neighbors || []);
        setLinks(res.data.links || []);
      } catch (e: any) {
        setError(e.response?.data?.detail || 'Bağlı cihazlar topolojisi alınırken bir hata oluştu.');
      } finally {
        setLoading(false);
      }
    };
    fetchSubgraph();
  }, [deviceId]);

  useEffect(() => {
    if (!root || !root.id) return;
    let cancelled = false;
    const fetchDetails = async () => {
      try {
        setLoadingDetails(true);
        setDetailsError(null);
        const res = await axios.get(`${API_ENDPOINTS.DEVICES}/${root.id}/details`);
        if (!cancelled) setRootDetails(res.data);
      } catch (e: any) {
        if (!cancelled) setDetailsError(e.response?.data?.detail || 'Cihaz performans detayları alınırken bir hata oluştu.');
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    };
    fetchDetails();
    return () => { cancelled = true; };
  }, [root]);

  const { nodes, edges } = useMemo(() => {
    if (!root) return { nodes: [], edges: [] };

    const nodeMap: { [ip: string]: Node } = {};

    const rootType = determineDeviceType(root);
    nodeMap[root.ip] = {
      id: String(root.id),
      position: { x: 0, y: 0 },
      type: 'custom',
      data: {
        device: root,
        isCore: true,
        iconElement: getDeviceIcon(rootType),
        healthScore: rootDetails?.health_score,
      },
      style: { width: 130 },
    };

    const neighborDevices = neighbors || [];
    const count = neighborDevices.length;
    const baseRadius = 280;

    neighborDevices.forEach((dev, index) => {
      const angle = (index / Math.max(count, 1)) * 2 * Math.PI - Math.PI / 2;
      const radius = baseRadius;
      const t = determineDeviceType(dev);

      nodeMap[dev.ip] = {
        id: String(dev.id),
        position: {
          x: radius * Math.cos(angle),
          y: radius * Math.sin(angle),
        },
        type: 'custom',
        data: {
          device: dev,
          isCore: false,
          iconElement: getDeviceIcon(t),
          healthScore: undefined,
        },
        style: { width: 120 },
      };
    });

    const nodesArr = Object.values(nodeMap);

    const edgesArr: Edge[] = links?.map((link) => {
      const sourceIp = String(link.source);
      const targetIp = String(link.target);
      const protocol = (link.protocol || '').toUpperCase();

      return {
        id: `e-${sourceIp}-${targetIp}`,
        source: nodeMap[sourceIp]?.id || String(root.id),
        target: nodeMap[targetIp]?.id || String(root.id),
        label: protocol && protocol !== 'UNKNOWN' ? (
          <div className="px-2 py-0.5 rounded-full bg-slate-900/90 border border-cyan-500/40 text-[8px] text-cyan-300 font-mono shadow-sm">
            {protocol}
          </div>
        ) : '',
        type: 'smoothstep',
        animated: true,
        style: {
          stroke: '#06b6d4',
          strokeWidth: 2,
          opacity: 0.85,
          filter: 'drop-shadow(0 0 4px rgba(6, 182, 212, 0.6))',
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#06b6d4' },
        data: { protocol, type: 'topology' },
      };
    }) || [];

    return { nodes: nodesArr, edges: edgesArr };
  }, [root, neighbors, links, rootDetails]);

  const downloadProSvg = async () => {
    if (isExportingProSvg) return;
    try {
      setIsExportingProSvg(true);
      await exportTopologyAsProSvg(nodes, edges, {
        filename: `connected-topology-${root?.ip || 'device'}.svg`,
        direction: 'RIGHT',
      });
    } catch (err) {
      console.error('Connected pro SVG export failed', err);
    } finally {
      setIsExportingProSvg(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 relative overflow-hidden">
      {/* Ambient glow */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/3 w-72 h-72 bg-cyan-500/3 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/3 w-72 h-72 bg-indigo-500/3 rounded-full blur-3xl" />
      </div>

      {/* Top Bar */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="absolute top-4 left-4 right-4 z-10 flex justify-between items-start pointer-events-none"
      >
        <div className="flex items-center gap-3 pointer-events-auto">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => navigate('/topology')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 text-slate-300 hover:text-white hover:border-slate-600 transition-all shadow-lg text-sm font-medium"
          >
            <ArrowLeft size={16} />
            <span>Ana Topoloji</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={downloadProSvg}
            disabled={isExportingProSvg || !root}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 text-slate-300 hover:text-white hover:border-slate-600 transition-all shadow-lg text-sm disabled:opacity-40"
          >
            <span className="font-bold text-[11px] text-indigo-400">SVG</span>
          </motion.button>

          <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 rounded-2xl px-5 py-3 shadow-2xl">
            <h1 className="text-lg font-bold text-white">
              Bağlı Cihazlar <span className="bg-gradient-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent">Topolojisi</span>
            </h1>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Ana cihaz: <span className="text-slate-300 font-mono">{root?.hostname || root?.ip || '...'}</span>
            </p>
          </div>
        </div>

        {/* Right status */}
        {root && (
          <div className="pointer-events-auto">
            <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 rounded-2xl px-4 py-3 shadow-2xl flex flex-col items-end gap-2">
              <span className="font-mono text-xs text-slate-300">{root.ip}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1.5 ${
                root.is_online
                  ? 'bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20'
                  : 'bg-red-500/10 text-red-400 ring-1 ring-red-500/20'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${root.is_online ? 'bg-emerald-400' : 'bg-red-500'}`} />
                {root.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}
              </span>
              <button
                onClick={() => navigate(
                  `/logs/${root.id}?device_ip=${encodeURIComponent(root.ip)}&hostname=${encodeURIComponent(root.hostname || '')}`,
                  { state: { fromTopology: true } },
                )}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-200 hover:bg-amber-500/10 transition-colors text-[10px] font-medium"
              >
                <FileSearch size={11} />
                Logları Gör
              </button>
            </div>
          </div>
        )}
      </motion.div>

      {/* Map Area */}
      <div className="flex-1 h-full pt-2">
        <div className="w-full h-full overflow-hidden relative">
          {/* Loading */}
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-20 bg-slate-950/60 backdrop-blur-sm">
              <div className="relative">
                <div className="w-14 h-14 rounded-full border-2 border-slate-700 border-t-cyan-400 animate-spin" />
                <Activity size={20} className="absolute inset-0 m-auto text-cyan-400" />
              </div>
              <p className="text-sm text-slate-400">Bağlı cihazlar yükleniyor...</p>
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="absolute inset-0 flex items-center justify-center z-20 bg-slate-950/70 backdrop-blur-sm">
              <div className="max-w-md mx-4 p-6 rounded-2xl bg-red-900/10 border border-red-700/40 shadow-2xl">
                <h3 className="font-bold text-red-300 mb-2">Topoloji yüklenemedi</h3>
                <p className="text-sm text-red-200/60">{error}</p>
              </div>
            </div>
          )}

          {/* No neighbors */}
          {!loading && !error && nodes.length === 1 && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="px-6 py-4 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 text-xs text-slate-400 shadow-xl max-w-sm text-center"
              >
                Bu cihaza ait ek bağlantı bulunamadı. Topoloji keşfi tamamlandığında bağlı cihazlar burada görüntülenecektir.
              </motion.div>
            </div>
          )}

          {/* Performance Overlay */}
          {root && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="absolute right-4 bottom-4 z-30 max-w-xs"
            >
              <div className="bg-slate-900/85 backdrop-blur-xl border border-slate-700/60 rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2 text-slate-300 text-xs">
                    <Cpu size={13} className="text-cyan-400" />
                    <span className="font-bold">Performans Özeti</span>
                  </div>
                  {loadingDetails && (
                    <Loader2 size={12} className="text-slate-500 animate-spin" />
                  )}
                </div>

                {detailsError && (
                  <p className="text-[10px] text-slate-500">{detailsError}</p>
                )}

                {!detailsError && rootDetails && (
                  <div className="space-y-2 text-[11px] text-slate-300">
                    {typeof rootDetails.cpu_usage === 'number' && (
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-500">CPU</span>
                          <span className="text-cyan-300 font-semibold">{rootDetails.cpu_usage.toFixed(1)}%</span>
                        </div>
                        <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-400 transition-all duration-700"
                            style={{ width: `${rootDetails.cpu_usage}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {typeof rootDetails.memory_usage === 'number' && (
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-500">RAM</span>
                          <span className="text-emerald-300 font-semibold">{rootDetails.memory_usage.toFixed(1)}%</span>
                        </div>
                        <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-700"
                            style={{ width: `${rootDetails.memory_usage}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {rootDetails.uptime && (
                      <div className="flex flex-col mt-1.5 pt-1.5 border-t border-slate-800/50">
                        <span className="text-slate-500 text-[10px]">Çalışma Süresi</span>
                        <span className="text-cyan-200 font-mono text-[10px]">{rootDetails.uptime}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.15}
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
              }}
              maskColor="rgba(15,23,42,0.75)"
            />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
};

export default ConnectedTopology;
