import React, { useState, useRef, useEffect } from 'react';
import {
  Search, RefreshCw, ImageIcon, FileText, Download, ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import axios from 'axios';
import { Node, Edge, NodeMouseHandler } from 'reactflow';

import { exportTopologyAsProSvg } from '../utils/topologyExport';

import { API_ENDPOINTS } from '../config';
import { useAuth } from '../context/AuthContext';
import { useDiscovery } from '../context/DiscoveryContext';

import TopologyMap from '../components/topology/TopologyMap';
import DiscoveryPanel from '../components/topology/DiscoveryPanel';
import DeviceDetails from '../components/topology/DeviceDetails';
import TopologyStats from '../components/topology/TopologyStats';
import { determineDeviceType, getDeviceIcon } from '../utils/deviceHelpers';
import { Device } from '../types/network';

const Topology: React.FC = () => {
  const { user, activeOrgId } = useAuth();
  const { isDiscovering, unknownDevicesList } = useDiscovery();

  const [selectedNode, setSelectedNode] = useState<Device | null>(null);
  const [selectedNodeDetails, setSelectedNodeDetails] = useState<any | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [showDiscoveryPanel, setShowDiscoveryPanel] = useState<boolean>(false);
  const [isTerminalMinimized, setIsTerminalMinimized] = useState<boolean>(false);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [nodesForExport, setNodesForExport] = useState<Node[]>([]);
  const [edgesForExport, setEdgesForExport] = useState<Edge[]>([]);
  const [visibleDeviceCount, setVisibleDeviceCount] = useState<number>(0);
  const [isExportingProSvg, setIsExportingProSvg] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [networkStats, setNetworkStats] = useState({ online: 0, offline: 0, edges: 0, backbone: 0 });

  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [detailsRefreshKey, setDetailsRefreshKey] = useState<number>(0);

  const onNodeClick: NodeMouseHandler = async (_, node) => {
    if (node.data.isCore) return;
    const device = node.data.device;
    setSelectedNode(device);
  };

  const onPaneClick = () => {
    setSelectedNode(null);
    setSelectedNodeDetails(null);
    setShowExportMenu(false);
  };

  useEffect(() => {
    if (!selectedNode) return;
    let cancelled = false;
    const fetchDetails = async () => {
      try {
        setLoadingDetails(true);
        const res = await axios.get(`${API_ENDPOINTS.DEVICES}/${selectedNode.id}/details`);
        if (!cancelled) setSelectedNodeDetails(res.data);
      } catch (e) {
        if (!cancelled) console.error('Detay çekilemedi:', e);
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    };
    fetchDetails();
    return () => { cancelled = true; };
  }, [selectedNode, selectedNode?.id, activeOrgId, detailsRefreshKey]);

  useEffect(() => {
    setSelectedNode(null);
    setSelectedNodeDetails(null);
    setRefreshTrigger((prev) => prev + 1);
  }, [activeOrgId]);

  const downloadImage = async () => {
    if (reactFlowWrapper.current) {
      const node = document.querySelector('.react-flow') as HTMLElement;
      if (node) {
        try {
          const dataUrl = await toPng(node, { backgroundColor: '#0f172a' });
          const link = document.createElement('a');
          link.download = 'network-topology.png';
          link.href = dataUrl;
          link.click();
        } catch (err) {
          console.error('Export failed', err);
        }
      }
    }
    setShowExportMenu(false);
  };

  const downloadPDF = () => {
    const doc = new jsPDF();
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 297, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.text('Network Topology Report', 20, 20);
    doc.setFontSize(12);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 30);

    let y = 50;
    nodesForExport.forEach((node, i) => {
      if (node.data.isCore) return;
      if (y > 280) {
        doc.addPage();
        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, 210, 297, 'F');
        y = 20;
      }
      const dev = node.data.device;
      doc.setTextColor(255, 255, 255);
      doc.text(`${i + 1}. ${dev.hostname || 'Unknown'} (${dev.ip})`, 20, y);
      doc.setFontSize(10);
      doc.setTextColor(148, 163, 184);
      doc.text(`   MAC: ${dev.mac || '-'} | Type: ${determineDeviceType(dev)}`, 20, y + 5);
      doc.setFontSize(12);
      y += 15;
    });
    doc.save('topology-report.pdf');
    setShowExportMenu(false);
  };

  const downloadProSvg = async () => {
    if (isExportingProSvg) return;
    try {
      setIsExportingProSvg(true);
      await exportTopologyAsProSvg(nodesForExport, edgesForExport, {
        filename: 'network-topology-pro.svg',
        direction: 'RIGHT',
      });
    } catch (err) {
      console.error('Pro SVG export failed', err);
    } finally {
      setIsExportingProSvg(false);
      setShowExportMenu(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-950 relative overflow-hidden">
      {/* Ambient background gradient */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/3 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-500/3 rounded-full blur-3xl" />
      </div>

      {/* Top Toolbar */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="absolute top-4 left-4 right-4 z-10 flex justify-between items-start pointer-events-none"
      >
        {/* Left: Title & Status */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 rounded-2xl px-5 py-3 shadow-2xl">
            <h1 className="text-xl font-bold text-white">
              Ağ <span className="bg-gradient-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent">Topolojisi</span>
            </h1>
            <div className="flex items-center gap-3 mt-1 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isDiscovering ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                <span className={isDiscovering ? 'text-emerald-400' : 'text-slate-500'}>
                  {isDiscovering ? 'Tarama aktif' : 'Bekleniyor'}
                </span>
              </div>
              <span className="text-slate-700">|</span>
              <span className="text-slate-400">
                <span className="text-white font-semibold">{visibleDeviceCount}</span> cihaz
              </span>
              {unknownDevicesList.length > 0 && (
                <>
                  <span className="text-slate-700">|</span>
                  <span className="text-amber-400">
                    <span className="font-semibold">{unknownDevicesList.length}</span> bilinmeyen
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {user?.role === 'admin' && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => { setShowDiscoveryPanel(!showDiscoveryPanel); setIsTerminalMinimized(false); }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border backdrop-blur-xl text-sm font-medium transition-all shadow-lg ${
                showDiscoveryPanel || isDiscovering
                  ? 'bg-cyan-600/90 border-cyan-400/50 text-white shadow-cyan-500/20'
                  : 'bg-slate-900/70 border-slate-700/50 text-slate-300 hover:text-white hover:border-slate-600'
              }`}
              title="Yeni Tarama Başlat"
            >
              <Search size={16} />
              <span className="hidden sm:inline">Tarama</span>
            </motion.button>
          )}

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setRefreshTrigger((prev) => prev + 1)}
            className="p-2.5 bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 text-slate-400 rounded-xl hover:text-white hover:border-slate-600 transition-all shadow-lg"
            title="Yenile"
          >
            <RefreshCw size={16} />
          </motion.button>

          {/* Export dropdown */}
          <div className="relative">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowExportMenu(!showExportMenu)}
              className="flex items-center gap-1.5 px-3 py-2.5 bg-slate-900/70 backdrop-blur-xl border border-slate-700/50 text-slate-400 rounded-xl hover:text-white hover:border-slate-600 transition-all shadow-lg"
              title="Dışa Aktar"
            >
              <Download size={16} />
              <ChevronDown size={12} />
            </motion.button>

            <AnimatePresence>
              {showExportMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-12 w-48 bg-slate-900/95 backdrop-blur-xl border border-slate-700/60 rounded-xl shadow-2xl overflow-hidden z-50"
                >
                  <button onClick={downloadImage} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/70 hover:text-white transition-colors">
                    <ImageIcon size={14} className="text-cyan-400" />
                    PNG Olarak İndir
                  </button>
                  <button
                    onClick={downloadProSvg}
                    disabled={isExportingProSvg}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/70 hover:text-white transition-colors disabled:opacity-40"
                  >
                    <span className="text-[10px] font-bold text-indigo-400 w-3.5">SVG</span>
                    {isExportingProSvg ? 'Hazırlanıyor...' : 'Profesyonel SVG'}
                  </button>
                  <button onClick={downloadPDF} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/70 hover:text-white transition-colors">
                    <FileText size={14} className="text-amber-400" />
                    PDF Raporu
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>

      {/* Discovery Terminal Modal */}
      <DiscoveryPanel
        showPanel={showDiscoveryPanel}
        onClose={() => setShowDiscoveryPanel(false)}
        isMinimized={isTerminalMinimized}
        setIsMinimized={setIsTerminalMinimized}
      />

      {/* Main Graph */}
      <TopologyMap
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        refreshTrigger={refreshTrigger}
        setNodesExport={setNodesForExport}
        setEdgesExport={setEdgesForExport}
        reactFlowWrapper={reactFlowWrapper}
        onStartDiscovery={() => { setShowDiscoveryPanel(true); setIsTerminalMinimized(false); }}
        selectedNode={selectedNode}
        hiddenIps={unknownDevicesList}
        onVisibleDeviceCountChange={setVisibleDeviceCount}
        onStatsChange={setNetworkStats}
      />

      {/* Stats Overlay */}
      {visibleDeviceCount > 0 && !selectedNode && (
        <TopologyStats
          totalDevices={visibleDeviceCount}
          onlineCount={networkStats.online}
          offlineCount={networkStats.offline}
          edgeCount={networkStats.edges}
          backboneCount={networkStats.backbone}
        />
      )}

      {/* Details Sidebar */}
      <AnimatePresence>
        {selectedNode && (
          <DeviceDetails
            selectedNode={selectedNode}
            selectedNodeDetails={selectedNodeDetails}
            loadingDetails={loadingDetails}
            onClose={() => setSelectedNode(null)}
            onRefresh={() => setDetailsRefreshKey((prev) => prev + 1)}
            getIcon={getDeviceIcon}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Topology;
