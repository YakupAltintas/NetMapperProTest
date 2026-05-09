import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import {
  SimDevice, SimConnection, SimNetwork, SimTrafficPacket,
  SimScanState, SimScanLog, SimScanType, SimVulnerability,
  SimAlert, SimACLRule, SimVLAN, SimDeviceGroup,
  SimNetworkHealthScore, SimPerformanceSnapshot,
  TrafficProfile, HistoryEntry,
} from '../types/simulation';

const STORAGE_KEY = 'netmapper-sim-networks';
const ACTIVE_KEY = 'netmapper-sim-active';
const AUTO_SAVE_INTERVAL = 30000;
const MAX_TRAFFIC_PACKETS = 500;
const MAX_PERFORMANCE_HISTORY = 500;
const ALERT_CPU_THRESHOLD = 90;
const ALERT_MEM_THRESHOLD = 90;

interface BackendSimNetwork {
  id: number;
  name: string;
  description: string | null;
  network_data: SimNetwork;
  created_at: string;
  updated_at: string;
}

interface BackendSimNetworkListItem {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  device_count: number;
  connection_count: number;
}

interface SimulationContextType {
  network: SimNetwork | null;
  savedNetworks: SimNetwork[];
  scanState: SimScanState;
  trafficPackets: SimTrafficPacket[];
  isTrafficRunning: boolean;
  trafficProfile: TrafficProfile;
  alerts: SimAlert[];
  history: HistoryEntry[];
  historyIndex: number;

  createNetwork: (name: string, description?: string) => SimNetwork;
  loadNetwork: (id: string) => void;
  saveNetwork: () => void;
  deleteNetwork: (id: string) => void;
  importNetwork: (json: string) => SimNetwork | null;
  exportNetwork: () => string;
  loadTemplate: (network: Omit<SimNetwork, 'id' | 'createdAt' | 'updatedAt'>) => void;
  cloneNetwork: (id: string) => SimNetwork | null;

  addDevice: (device: SimDevice) => void;
  addDevicesBulk: (devices: SimDevice[]) => void;
  updateDevice: (id: string, updates: Partial<SimDevice>) => void;
  removeDevice: (id: string) => void;
  cloneDevice: (deviceId: string) => void;

  addConnection: (connection: SimConnection) => void;
  updateConnection: (id: string, updates: Partial<SimConnection>) => void;
  removeConnection: (id: string) => void;

  startScan: (subnet?: string, scanType?: SimScanType) => void;
  pauseScan: () => void;
  resumeScan: () => void;
  stopScan: () => void;

  startTraffic: () => void;
  stopTraffic: () => void;
  clearTraffic: () => void;
  setTrafficProfile: (profile: TrafficProfile) => void;

  fluctuateDeviceMetrics: () => void;

  addAlert: (alert: Omit<SimAlert, 'id' | 'timestamp' | 'acknowledged'>) => void;
  acknowledgeAlert: (id: string) => void;
  clearAlerts: () => void;

  addACLRule: (rule: SimACLRule) => void;
  updateACLRule: (id: string, updates: Partial<SimACLRule>) => void;
  removeACLRule: (id: string) => void;

  addVLAN: (vlan: SimVLAN) => void;
  updateVLAN: (id: number, updates: Partial<SimVLAN>) => void;
  removeVLAN: (id: number) => void;

  addDeviceGroup: (group: SimDeviceGroup) => void;
  updateDeviceGroup: (id: string, updates: Partial<SimDeviceGroup>) => void;
  removeDeviceGroup: (id: string) => void;

  calculateHealthScore: () => SimNetworkHealthScore | null;

  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const SimulationContext = createContext<SimulationContextType | null>(null);

const BACKEND_ID_MAP_KEY = 'netmapper-sim-backend-ids';

function loadSavedNetworks(): SimNetwork[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function persistNetworks(networks: SimNetwork[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(networks));
  } catch (e) {
    console.warn('localStorage limit exceeded, consider cleaning old networks', e);
  }
}

function loadBackendIdMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(BACKEND_ID_MAP_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function persistBackendIdMap(map: Record<string, number>) {
  try {
    localStorage.setItem(BACKEND_ID_MAP_KEY, JSON.stringify(map));
  } catch {}
}

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const PROTOCOLS: SimTrafficPacket['protocol'][] = ['TCP', 'UDP', 'HTTP', 'HTTPS', 'DNS', 'ICMP', 'ARP', 'SSH'];

const TRAFFIC_PROFILE_WEIGHTS: Record<TrafficProfile, Record<string, number>> = {
  random: { TCP: 1, UDP: 1, HTTP: 1, HTTPS: 1, DNS: 1, ICMP: 1, ARP: 1, SSH: 1 },
  office: { TCP: 1, UDP: 0.5, HTTP: 3, HTTPS: 4, DNS: 2, ICMP: 0.3, ARP: 0.5, SSH: 0.5 },
  database: { TCP: 4, UDP: 0.5, HTTP: 1, HTTPS: 1, DNS: 1, ICMP: 0.2, ARP: 0.3, SSH: 2 },
  'iot-telemetry': { TCP: 2, UDP: 3, HTTP: 2, HTTPS: 1, DNS: 1, ICMP: 0.5, ARP: 1, SSH: 0.3 },
  'ddos-attack': { TCP: 5, UDP: 5, HTTP: 3, HTTPS: 2, DNS: 4, ICMP: 4, ARP: 2, SSH: 1 },
  'web-heavy': { TCP: 2, UDP: 0.5, HTTP: 4, HTTPS: 5, DNS: 3, ICMP: 0.2, ARP: 0.3, SSH: 0.5 },
};

function weightedRandomProtocol(profile: TrafficProfile): SimTrafficPacket['protocol'] {
  const weights = TRAFFIC_PROFILE_WEIGHTS[profile];
  const entries = Object.entries(weights);
  const totalWeight = entries.reduce((sum, [, w]) => sum + w, 0);
  let random = Math.random() * totalWeight;
  for (const [proto, weight] of entries) {
    random -= weight;
    if (random <= 0) return proto as SimTrafficPacket['protocol'];
  }
  return 'TCP';
}

function generateTrafficPacket(
  devices: SimDevice[],
  profile: TrafficProfile,
  aclRules?: SimACLRule[],
): SimTrafficPacket | null {
  const onlineDevices = devices.filter(d => d.is_online);
  if (onlineDevices.length < 2) return null;

  const src = onlineDevices[Math.floor(Math.random() * onlineDevices.length)];
  const candidates = onlineDevices.filter(d => d.id !== src.id);
  if (candidates.length === 0) return null;
  const dst = candidates[Math.floor(Math.random() * candidates.length)];

  const protocol = weightedRandomProtocol(profile);
  const portMap: Record<string, number> = {
    HTTP: 80, HTTPS: 443, DNS: 53, SSH: 22, TCP: 8080, UDP: 5060, ICMP: 0, ARP: 0,
  };

  const infoMap: Record<string, string[]> = {
    TCP: ['SYN', 'SYN-ACK', 'ACK', 'FIN', 'RST', 'PSH-ACK'],
    UDP: ['Data', 'Keepalive', 'Stream'],
    HTTP: ['GET /index.html', 'POST /api/data', 'GET /api/status', 'PUT /api/config', '200 OK', '404 Not Found'],
    HTTPS: ['TLS Handshake', 'Application Data', 'Change Cipher Spec', 'Client Hello', 'Server Hello'],
    DNS: [`A? ${dst.hostname}.local`, `AAAA? ${dst.hostname}`, `PTR? ${dst.ip}`, `A ${dst.hostname} -> ${dst.ip}`],
    ICMP: ['Echo Request', 'Echo Reply', 'Destination Unreachable', 'Time Exceeded'],
    ARP: [`Who has ${dst.ip}? Tell ${src.ip}`, `${src.ip} is at ${src.mac}`],
    SSH: ['Key Exchange Init', 'New Keys', 'Encrypted packet', 'Diffie-Hellman Key Exchange'],
  };

  const infos = infoMap[protocol] || ['Data'];
  const destPort = portMap[protocol] || (1024 + Math.floor(Math.random() * 64000));

  let blocked = false;
  if (aclRules && aclRules.length > 0) {
    const matchingRule = aclRules.find(r =>
      r.enabled &&
      ((r.sourceDeviceId === src.id && r.destDeviceId === dst.id) ||
       (r.sourceDeviceId === '*' || r.destDeviceId === '*')) &&
      (r.protocol === 'any' || r.protocol.toUpperCase() === protocol) &&
      (!r.port || r.port === destPort)
    );
    if (matchingRule && matchingRule.action === 'deny') {
      blocked = true;
    }
  }

  return {
    id: uid(),
    timestamp: Date.now(),
    sourceIp: src.ip,
    destIp: dst.ip,
    sourcePort: 1024 + Math.floor(Math.random() * 64000),
    destPort,
    protocol,
    size: Math.floor(Math.random() * 1460) + 40,
    ttl: [64, 128, 255][Math.floor(Math.random() * 3)],
    info: blocked ? `[BLOCKED] ${infos[Math.floor(Math.random() * infos.length)]}` : infos[Math.floor(Math.random() * infos.length)],
    dropped: Math.random() < 0.02,
    blocked,
  };
}

const VULNERABILITY_DATABASE: Omit<SimVulnerability, 'id'>[] = [
  { cve: 'CVE-2023-20198', severity: 'critical', title: 'Cisco IOS XE Web UI Privilege Escalation', description: 'Remote attacker can create admin account via HTTP/HTTPS', affectedService: 'HTTP', affectedPort: 80, cvss: 10.0, remediation: 'Disable HTTP/HTTPS server or upgrade IOS XE' },
  { cve: 'CVE-2023-27997', severity: 'critical', title: 'FortiOS Heap Buffer Overflow', description: 'Pre-authentication remote code execution via SSL VPN', affectedService: 'HTTPS', affectedPort: 443, cvss: 9.8, remediation: 'Upgrade FortiOS to latest version' },
  { cve: 'CVE-2022-40684', severity: 'critical', title: 'Fortinet Auth Bypass', description: 'Authentication bypass using alternate path', affectedService: 'HTTPS', affectedPort: 443, cvss: 9.6, remediation: 'Apply FortiOS patch' },
  { cve: 'CVE-2021-44228', severity: 'critical', title: 'Log4Shell RCE', description: 'Apache Log4j2 JNDI injection allowing RCE', affectedService: 'HTTP', affectedPort: 8080, cvss: 10.0, remediation: 'Upgrade Log4j to 2.17.0+' },
  { cve: 'CVE-2023-44487', severity: 'high', title: 'HTTP/2 Rapid Reset Attack', description: 'Denial of service via HTTP/2 stream reset', affectedService: 'HTTPS', affectedPort: 443, cvss: 7.5, remediation: 'Apply web server patches' },
  { cve: 'CVE-2023-4966', severity: 'high', title: 'Citrix Bleed', description: 'Information disclosure in NetScaler ADC', affectedService: 'HTTPS', affectedPort: 443, cvss: 7.5, remediation: 'Upgrade NetScaler ADC firmware' },
  { cve: 'CVE-2022-22965', severity: 'high', title: 'Spring4Shell RCE', description: 'Remote code execution in Spring Framework', affectedService: 'HTTP', affectedPort: 8080, cvss: 9.8, remediation: 'Upgrade Spring Framework to 5.3.18+' },
  { cve: 'CVE-2021-34527', severity: 'high', title: 'PrintNightmare', description: 'Windows Print Spooler RCE vulnerability', affectedService: 'SMB', affectedPort: 445, cvss: 8.8, remediation: 'Apply Windows security update KB5004945' },
  { cve: 'CVE-2020-1472', severity: 'critical', title: 'Zerologon', description: 'Netlogon privilege escalation', affectedService: 'MSRPC', affectedPort: 135, cvss: 10.0, remediation: 'Apply Windows security update' },
  { cve: 'CVE-2023-38545', severity: 'high', title: 'curl SOCKS5 Heap Overflow', description: 'Heap-based buffer overflow in SOCKS5 proxy handshake', affectedService: 'HTTP', affectedPort: 80, cvss: 7.5, remediation: 'Upgrade curl to 8.4.0+' },
  { cve: 'CVE-2019-0708', severity: 'critical', title: 'BlueKeep RDP', description: 'Remote Desktop Services RCE', affectedService: 'RDP', affectedPort: 3389, cvss: 9.8, remediation: 'Apply Windows security update or disable RDP' },
  { cve: 'CVE-2023-23397', severity: 'high', title: 'Outlook NTLM Relay', description: 'Microsoft Outlook privilege escalation', affectedService: 'SMB', affectedPort: 445, cvss: 9.8, remediation: 'Apply Microsoft security update' },
  { cve: 'CVE-2021-21985', severity: 'critical', title: 'vCenter RCE', description: 'VMware vCenter Server remote code execution', affectedService: 'HTTPS', affectedPort: 443, cvss: 9.8, remediation: 'Upgrade vCenter to latest version' },
  { cve: 'CVE-2017-0144', severity: 'high', title: 'EternalBlue SMB', description: 'SMBv1 remote code execution', affectedService: 'SMB', affectedPort: 445, cvss: 8.1, remediation: 'Disable SMBv1, apply MS17-010' },
  { cve: 'CVE-2023-32784', severity: 'medium', title: 'KeePass Memory Dump', description: 'Master password recovery from memory', affectedService: 'SSH', affectedPort: 22, cvss: 5.5, remediation: 'Upgrade KeePass to 2.54+' },
  { cve: 'CVE-2022-41040', severity: 'high', title: 'ProxyNotShell', description: 'Microsoft Exchange SSRF + RCE', affectedService: 'HTTPS', affectedPort: 443, cvss: 8.8, remediation: 'Apply Exchange security update' },
];

function findVulnerabilitiesForDevice(device: SimDevice): SimVulnerability[] {
  if (!device.is_online) return [];
  const vulns: SimVulnerability[] = [];
  const servicePorts = device.services.map(s => s.port);
  const serviceNames = device.services.map(s => s.service_name.toLowerCase());

  for (const vuln of VULNERABILITY_DATABASE) {
    if (!servicePorts.includes(vuln.affectedPort)) continue;
    const hasService = serviceNames.some(sn =>
      sn.includes(vuln.affectedService.toLowerCase()) ||
      vuln.affectedService.toLowerCase().includes(sn)
    );
    if (!hasService && vuln.affectedPort !== 80 && vuln.affectedPort !== 443) continue;

    if (Math.random() < 0.35) {
      vulns.push({ ...vuln, id: uid() });
    }
  }
  return vulns;
}

export const SimulationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [network, setNetwork] = useState<SimNetwork | null>(null);
  const [savedNetworks, setSavedNetworks] = useState<SimNetwork[]>(loadSavedNetworks);
  const [scanState, setScanState] = useState<SimScanState>({
    status: 'idle', progress: 0, discoveredDevices: [], currentTarget: null,
    logs: [], startedAt: null, scanType: 'quick',
  });
  const [trafficPackets, setTrafficPackets] = useState<SimTrafficPacket[]>([]);
  const [isTrafficRunning, setIsTrafficRunning] = useState(false);
  const [trafficProfile, setTrafficProfileState] = useState<TrafficProfile>('random');
  const [alerts, setAlerts] = useState<SimAlert[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trafficTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanQueueRef = useRef<SimDevice[]>([]);
  const networkRef = useRef<SimNetwork | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanPausedRef = useRef(false);
  const backendIdMapRef = useRef<Record<string, number>>(loadBackendIdMap());

  useEffect(() => { networkRef.current = network; }, [network]);

  const saveToBackend = useCallback(async (net: SimNetwork) => {
    const backendId = backendIdMapRef.current[net.id];
    try {
      if (backendId) {
        try {
          await axios.put(`${API_ENDPOINTS.SIMULATION}/${backendId}`, {
            name: net.name,
            description: net.description,
            network_data: net,
          });
        } catch (e: any) {
          // DB reset / stale mapping scenario:
          // if target row no longer exists, recreate and repair local->backend id map.
          if (e?.response?.status === 404) {
            const res = await axios.post(`${API_ENDPOINTS.SIMULATION}/`, {
              name: net.name,
              description: net.description,
              network_data: net,
            });
            backendIdMapRef.current[net.id] = res.data.id;
            persistBackendIdMap(backendIdMapRef.current);
          } else {
            throw e;
          }
        }
      } else {
        const res = await axios.post(`${API_ENDPOINTS.SIMULATION}/`, {
          name: net.name,
          description: net.description,
          network_data: net,
        });
        backendIdMapRef.current[net.id] = res.data.id;
        persistBackendIdMap(backendIdMapRef.current);
      }
    } catch (e) {
      console.warn('Backend sync failed, data preserved in localStorage', e);
    }
  }, []);

  const deleteFromBackend = useCallback(async (localId: string) => {
    const backendId = backendIdMapRef.current[localId];
    if (!backendId) return;
    try {
      await axios.delete(`${API_ENDPOINTS.SIMULATION}/${backendId}`);
      delete backendIdMapRef.current[localId];
      persistBackendIdMap(backendIdMapRef.current);
    } catch (e: any) {
      // If already missing on backend, keep local mapping clean anyway.
      if (e?.response?.status === 404) {
        delete backendIdMapRef.current[localId];
        persistBackendIdMap(backendIdMapRef.current);
        return;
      }
      console.warn('Backend delete failed', e);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadFromBackend() {
      try {
        const res = await axios.get<BackendSimNetworkListItem[]>(`${API_ENDPOINTS.SIMULATION}/`);
        if (cancelled) return;

        if (res.data.length > 0) {
          const detailPromises = res.data.map(item =>
            axios.get<BackendSimNetwork>(`${API_ENDPOINTS.SIMULATION}/${item.id}`)
          );
          const details = await Promise.all(detailPromises);
          if (cancelled) return;

          const backendNetworks: SimNetwork[] = [];
          const idMap: Record<string, number> = {};

          for (const d of details) {
            const net = d.data.network_data;
            if (net && net.id) {
              backendNetworks.push(net);
              idMap[net.id] = d.data.id;
            }
          }

          backendIdMapRef.current = idMap;
          persistBackendIdMap(idMap);

          if (backendNetworks.length > 0) {
            setSavedNetworks(backendNetworks);
            persistNetworks(backendNetworks);

            const activeId = localStorage.getItem(ACTIVE_KEY);
            if (activeId) {
              const found = backendNetworks.find(n => n.id === activeId);
              if (found) setNetwork(found);
            }
            return;
          }
        }
      } catch {
        // Backend unavailable — fall back to localStorage
      }

      if (cancelled) return;
      const local = loadSavedNetworks();
      setSavedNetworks(local);
      const activeId = localStorage.getItem(ACTIVE_KEY);
      if (activeId) {
        const found = local.find(n => n.id === activeId);
        if (found) setNetwork(found);
      }
    }

    loadFromBackend();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    autoSaveTimerRef.current = setInterval(() => {
      const current = networkRef.current;
      if (current) {
        const now = new Date().toISOString();
        const updated = { ...current, updatedAt: now };
        setSavedNetworks(prev => {
          const nets = prev.map(n => n.id === updated.id ? updated : n);
          if (!nets.find(n => n.id === updated.id)) nets.push(updated);
          persistNetworks(nets);
          return nets;
        });
        saveToBackend(updated);
      }
    }, AUTO_SAVE_INTERVAL);
    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  }, [saveToBackend]);

  const pushHistory = useCallback((entry: Omit<HistoryEntry, 'timestamp'>) => {
    setHistory(prev => {
      const trimmed = prev.slice(0, historyIndex + 1);
      return [...trimmed, { ...entry, timestamp: Date.now() }].slice(-50);
    });
    setHistoryIndex(prev => prev + 1);
  }, [historyIndex]);

  const undo = useCallback(() => {
    if (historyIndex < 0) return;
    const entry = history[historyIndex];
    if (!entry) return;

    setNetwork(prev => {
      if (!prev) return prev;
      switch (entry.type) {
        case 'add_device':
          return { ...prev, devices: prev.devices.filter(d => d.id !== entry.data.id), updatedAt: new Date().toISOString() };
        case 'add_devices_bulk': {
          const ids = new Set((entry.data.devices as SimDevice[]).map(d => d.id));
          return { ...prev, devices: prev.devices.filter(d => !ids.has(d.id)), updatedAt: new Date().toISOString() };
        }
        case 'remove_device':
          return { ...prev, devices: [...prev.devices, entry.reverseData.device], connections: [...prev.connections, ...(entry.reverseData.connections || [])], updatedAt: new Date().toISOString() };
        case 'update_device':
          return { ...prev, devices: prev.devices.map(d => d.id === entry.data.id ? { ...d, ...entry.reverseData } : d), updatedAt: new Date().toISOString() };
        case 'add_connection':
          return { ...prev, connections: prev.connections.filter(c => c.id !== entry.data.id), updatedAt: new Date().toISOString() };
        case 'remove_connection':
          return { ...prev, connections: [...prev.connections, entry.reverseData], updatedAt: new Date().toISOString() };
        case 'update_connection':
          return { ...prev, connections: prev.connections.map(c => c.id === entry.data.id ? { ...c, ...entry.reverseData } : c), updatedAt: new Date().toISOString() };
        default:
          return prev;
      }
    });
    setHistoryIndex(prev => prev - 1);
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const entry = history[historyIndex + 1];
    if (!entry) return;

    setNetwork(prev => {
      if (!prev) return prev;
      switch (entry.type) {
        case 'add_device':
          return { ...prev, devices: [...prev.devices, entry.data], updatedAt: new Date().toISOString() };
        case 'add_devices_bulk':
          return {
            ...prev,
            devices: [...prev.devices, ...(entry.data.devices as SimDevice[])],
            updatedAt: new Date().toISOString(),
          };
        case 'remove_device':
          return { ...prev, devices: prev.devices.filter(d => d.id !== entry.data.id), connections: prev.connections.filter(c => c.sourceId !== entry.data.id && c.targetId !== entry.data.id), updatedAt: new Date().toISOString() };
        case 'update_device':
          return { ...prev, devices: prev.devices.map(d => d.id === entry.data.id ? { ...d, ...entry.data.updates } : d), updatedAt: new Date().toISOString() };
        case 'add_connection':
          return { ...prev, connections: [...prev.connections, entry.data], updatedAt: new Date().toISOString() };
        case 'remove_connection':
          return { ...prev, connections: prev.connections.filter(c => c.id !== entry.data.id), updatedAt: new Date().toISOString() };
        case 'update_connection':
          return { ...prev, connections: prev.connections.map(c => c.id === entry.data.id ? { ...c, ...entry.data.updates } : c), updatedAt: new Date().toISOString() };
        default:
          return prev;
      }
    });
    setHistoryIndex(prev => prev + 1);
  }, [history, historyIndex]);

  const createNetwork = useCallback((name: string, description = '') => {
    const net: SimNetwork = {
      id: uid(), name, description, devices: [], connections: [],
      subnets: ['192.168.1.0/24'], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      vlans: [], groups: [], aclRules: [], alerts: [], performanceHistory: [],
    };
    setNetwork(net);
    setSavedNetworks(prev => {
      const updated = [...prev, net];
      persistNetworks(updated);
      return updated;
    });
    localStorage.setItem(ACTIVE_KEY, net.id);
    setHistory([]);
    setHistoryIndex(-1);
    saveToBackend(net);
    return net;
  }, [saveToBackend]);

  const loadNetwork = useCallback((id: string) => {
    setSavedNetworks(prev => {
      const found = prev.find(n => n.id === id);
      if (found) {
        setNetwork({ ...found });
        localStorage.setItem(ACTIVE_KEY, id);
        setHistory([]);
        setHistoryIndex(-1);
      }
      return prev;
    });
  }, []);

  const saveNetwork = useCallback(() => {
    if (!network) return;
    const now = new Date().toISOString();
    const updated = { ...network, updatedAt: now };
    setNetwork(updated);
    setSavedNetworks(prev => {
      const nets = prev.map(n => n.id === updated.id ? updated : n);
      if (!nets.find(n => n.id === updated.id)) nets.push(updated);
      persistNetworks(nets);
      return nets;
    });
    saveToBackend(updated);
  }, [network, saveToBackend]);

  const deleteNetwork = useCallback((id: string) => {
    setSavedNetworks(prev => {
      const filtered = prev.filter(n => n.id !== id);
      persistNetworks(filtered);
      return filtered;
    });
    setNetwork(prev => {
      if (prev?.id === id) {
        localStorage.removeItem(ACTIVE_KEY);
        return null;
      }
      return prev;
    });
    deleteFromBackend(id);
  }, [deleteFromBackend]);

  const cloneNetwork = useCallback((id: string): SimNetwork | null => {
    const source = savedNetworks.find(n => n.id === id);
    if (!source) return null;
    const cloned: SimNetwork = {
      ...JSON.parse(JSON.stringify(source)),
      id: uid(),
      name: `${source.name} (Kopya)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setNetwork(cloned);
    setSavedNetworks(prev => {
      const updated = [...prev, cloned];
      persistNetworks(updated);
      return updated;
    });
    localStorage.setItem(ACTIVE_KEY, cloned.id);
    saveToBackend(cloned);
    return cloned;
  }, [savedNetworks, saveToBackend]);

  const importNetwork = useCallback((json: string): SimNetwork | null => {
    try {
      const data = JSON.parse(json) as SimNetwork;
      data.id = uid();
      data.createdAt = new Date().toISOString();
      data.updatedAt = new Date().toISOString();
      setNetwork(data);
      setSavedNetworks(prev => {
        const updated = [...prev, data];
        persistNetworks(updated);
        return updated;
      });
      localStorage.setItem(ACTIVE_KEY, data.id);
      saveToBackend(data);
      return data;
    } catch { return null; }
  }, [saveToBackend]);

  const exportNetwork = useCallback((): string => {
    return network ? JSON.stringify(network, null, 2) : '{}';
  }, [network]);

  const loadTemplate = useCallback((tmpl: Omit<SimNetwork, 'id' | 'createdAt' | 'updatedAt'>) => {
    const net: SimNetwork = {
      ...tmpl,
      id: uid(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setNetwork(net);
    setSavedNetworks(prev => {
      const updated = [...prev, net];
      persistNetworks(updated);
      return updated;
    });
    localStorage.setItem(ACTIVE_KEY, net.id);
    saveToBackend(net);
  }, [saveToBackend]);

  const addDevice = useCallback((device: SimDevice) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const subnets = prev.subnets.includes(device.subnet) ? prev.subnets : [...prev.subnets, device.subnet];
      return { ...prev, devices: [...prev.devices, device], subnets, updatedAt: new Date().toISOString() };
    });
    pushHistory({ type: 'add_device', data: device, reverseData: null });
  }, [pushHistory]);

  const addDevicesBulk = useCallback((devices: SimDevice[]) => {
    if (devices.length === 0) return;
    setNetwork(prev => {
      if (!prev) return prev;
      const subnets = [...prev.subnets];
      for (const d of devices) {
        if (!subnets.includes(d.subnet)) subnets.push(d.subnet);
      }
      return {
        ...prev,
        devices: [...prev.devices, ...devices],
        subnets,
        updatedAt: new Date().toISOString(),
      };
    });
    pushHistory({ type: 'add_devices_bulk', data: { devices }, reverseData: null });
  }, [pushHistory]);

  const updateDevice = useCallback((id: string, updates: Partial<SimDevice>) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const oldDevice = prev.devices.find(d => d.id === id);
      if (oldDevice) {
        const reverseUpdates: Partial<SimDevice> = {};
        for (const key of Object.keys(updates) as (keyof SimDevice)[]) {
          (reverseUpdates as any)[key] = (oldDevice as any)[key];
        }
        pushHistory({ type: 'update_device', data: { id, updates }, reverseData: reverseUpdates });
      }
      return {
        ...prev,
        devices: prev.devices.map(d => d.id === id ? { ...d, ...updates } : d),
        updatedAt: new Date().toISOString(),
      };
    });
  }, [pushHistory]);

  const removeDevice = useCallback((id: string) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const device = prev.devices.find(d => d.id === id);
      const relatedConnections = prev.connections.filter(c => c.sourceId === id || c.targetId === id);
      if (device) {
        pushHistory({ type: 'remove_device', data: { id }, reverseData: { device, connections: relatedConnections } });
      }
      return {
        ...prev,
        devices: prev.devices.filter(d => d.id !== id),
        connections: prev.connections.filter(c => c.sourceId !== id && c.targetId !== id),
        updatedAt: new Date().toISOString(),
      };
    });
  }, [pushHistory]);

  const cloneDevice = useCallback((deviceId: string) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const source = prev.devices.find(d => d.id === deviceId);
      if (!source) return prev;
      const existingIps = prev.devices.map(d => d.ip);

      const parts = source.subnet.split('/')[0].split('.').map(Number);
      let clonedIp = source.ip;
      for (let i = 2; i < 254; i++) {
        const ip = `${parts[0]}.${parts[1]}.${parts[2]}.${i}`;
        if (!existingIps.includes(ip)) { clonedIp = ip; break; }
      }
      const hex = () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
      const clonedMac = `${hex()}:${hex()}:${hex()}:${hex()}:${hex()}:${hex()}`.toUpperCase();

      const cloned: SimDevice = {
        ...JSON.parse(JSON.stringify(source)),
        id: `sim-dev-clone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ip: clonedIp,
        mac: clonedMac,
        hostname: `${source.hostname}-COPY`,
        position: { x: source.position.x + 50, y: source.position.y + 50 },
      };
      pushHistory({ type: 'add_device', data: cloned, reverseData: null });
      return { ...prev, devices: [...prev.devices, cloned], updatedAt: new Date().toISOString() };
    });
  }, [pushHistory]);

  const addConnection = useCallback((connection: SimConnection) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, connections: [...prev.connections, connection], updatedAt: new Date().toISOString() };
    });
    pushHistory({ type: 'add_connection', data: connection, reverseData: null });
  }, [pushHistory]);

  const updateConnection = useCallback((id: string, updates: Partial<SimConnection>) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const oldConn = prev.connections.find(c => c.id === id);
      if (oldConn) {
        const reverseUpdates: Partial<SimConnection> = {};
        for (const key of Object.keys(updates) as (keyof SimConnection)[]) {
          (reverseUpdates as any)[key] = (oldConn as any)[key];
        }
        pushHistory({ type: 'update_connection', data: { id, updates }, reverseData: reverseUpdates });
      }
      return {
        ...prev,
        connections: prev.connections.map(c => c.id === id ? { ...c, ...updates } : c),
        updatedAt: new Date().toISOString(),
      };
    });
  }, [pushHistory]);

  const removeConnection = useCallback((id: string) => {
    setNetwork(prev => {
      if (!prev) return prev;
      const conn = prev.connections.find(c => c.id === id);
      if (conn) {
        pushHistory({ type: 'remove_connection', data: { id }, reverseData: conn });
      }
      return { ...prev, connections: prev.connections.filter(c => c.id !== id), updatedAt: new Date().toISOString() };
    });
  }, [pushHistory]);

  const addScanLog = useCallback((message: string, type: SimScanLog['type'] = 'info') => {
    setScanState(prev => ({
      ...prev,
      logs: [...prev.logs, { id: uid(), timestamp: Date.now(), message, type }],
    }));
  }, []);

  const processNextScanDevice = useCallback(() => {
    if (scanPausedRef.current) return;
    const queue = scanQueueRef.current;
    const currentNetwork = networkRef.current;

    if (queue.length === 0) {
      setScanState(prev => ({
        ...prev, status: 'completed', progress: 100, currentTarget: null,
      }));
      addScanLog('Tarama tamamlandı. Tüm cihazlar keşfedildi.', 'success');
      return;
    }

    const device = queue.shift()!;
    const total = currentNetwork?.devices.length ?? 1;
    const discovered = total - queue.length;
    const progress = Math.round((discovered / total) * 100);

    setScanState(prev => ({ ...prev, currentTarget: device.ip, progress }));
    addScanLog(`Taranıyor: ${device.ip}...`, 'info');

    const delay = 300 + Math.random() * 1200;
    scanTimerRef.current = setTimeout(() => {
      if (scanPausedRef.current) return;

      setScanState(prev => {
        const scanType = prev.scanType;
        const newLogs: SimScanLog[] = [];

        if (device.is_online) {
          newLogs.push({ id: uid(), timestamp: Date.now(), message: `[+] ${device.ip} (${device.hostname}) — ${device.vendor} ${device.os_family} — ${device.services.length} servis keşfedildi`, type: 'success' });

          if (device.services.length > 0) {
            const svcList = device.services.map(s => `${s.port}/${s.protocol} ${s.service_name}`).join(', ');
            newLogs.push({ id: uid(), timestamp: Date.now(), message: `    Portlar: ${svcList}`, type: 'info' });
          }

          if (scanType === 'os-detection' || scanType === 'full') {
            newLogs.push({ id: uid(), timestamp: Date.now(), message: `    OS Detection: ${device.os_family} (${device.vendor})`, type: 'info' });
          }

          if (device.snmp.community) {
            newLogs.push({ id: uid(), timestamp: Date.now(), message: `    SNMP erişimi doğrulandı (community: ${device.snmp.community})`, type: 'success' });
          }

          if (scanType === 'vulnerability') {
            const vulns = findVulnerabilitiesForDevice(device);
            if (vulns.length > 0) {
              newLogs.push({ id: uid(), timestamp: Date.now(), message: `    [!] ${vulns.length} güvenlik açığı tespit edildi:`, type: 'warning' });
              vulns.forEach(v => {
                newLogs.push({ id: uid(), timestamp: Date.now(), message: `        ${v.cve} (${v.severity.toUpperCase()}) - ${v.title} [CVSS: ${v.cvss}]`, type: v.severity === 'critical' ? 'error' : 'warning' });
              });
              return {
                ...prev,
                discoveredDevices: [...prev.discoveredDevices, device.id],
                vulnerabilitiesFound: [...(prev.vulnerabilitiesFound || []), ...vulns],
                logs: [...prev.logs, ...newLogs],
              };
            }
          }

          if (scanType === 'stealth') {
            newLogs.push({ id: uid(), timestamp: Date.now(), message: `    [stealth] SYN scan tamamlandı, bağlantı kurulmadı`, type: 'info' });
          }
        } else {
          newLogs.push({ id: uid(), timestamp: Date.now(), message: `[-] ${device.ip} — Cihaz çevrimdışı veya yanıt vermiyor`, type: 'warning' });
        }

        return {
          ...prev,
          discoveredDevices: [...prev.discoveredDevices, device.id],
          logs: [...prev.logs, ...newLogs],
        };
      });

      processNextScanDevice();
    }, delay);
  }, [addScanLog]);

  const startScan = useCallback((subnet?: string, scanType: SimScanType = 'quick') => {
    const currentNetwork = networkRef.current;
    if (!currentNetwork || currentNetwork.devices.length === 0) return;

    let devices = currentNetwork.devices;
    if (subnet) devices = devices.filter(d => d.subnet === subnet);

    scanPausedRef.current = false;
    scanQueueRef.current = [...devices];
    setScanState({
      status: 'scanning', progress: 0, discoveredDevices: [],
      currentTarget: null, logs: [], startedAt: Date.now(), scanType,
      vulnerabilitiesFound: [],
    });

    const targetSubnet = subnet || currentNetwork.subnets[0] || '192.168.1.0/24';
    const scanTypeLabels: Record<SimScanType, string> = {
      quick: 'Quick Scan', full: 'Full Port Scan', 'os-detection': 'OS Detection Scan',
      vulnerability: 'Vulnerability Scan', stealth: 'Stealth SYN Scan',
    };
    addScanLog(`NetMapper Simulation Engine v1.0`, 'info');
    addScanLog(`Tarama türü: ${scanTypeLabels[scanType]}`, 'info');
    addScanLog(`Hedef subnet: ${targetSubnet}`, 'info');
    addScanLog(`Toplam ${devices.length} cihaz taranacak...`, 'info');
    addScanLog('─'.repeat(50), 'info');

    setTimeout(() => processNextScanDevice(), 500);
  }, [addScanLog, processNextScanDevice]);

  const pauseScan = useCallback(() => {
    scanPausedRef.current = true;
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    setScanState(prev => ({ ...prev, status: 'paused' }));
    addScanLog('Tarama duraklatıldı.', 'warning');
  }, [addScanLog]);

  const resumeScan = useCallback(() => {
    scanPausedRef.current = false;
    setScanState(prev => ({ ...prev, status: 'scanning' }));
    addScanLog('Tarama devam ediyor...', 'info');
    setTimeout(() => processNextScanDevice(), 300);
  }, [addScanLog, processNextScanDevice]);

  const stopScan = useCallback(() => {
    scanPausedRef.current = false;
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    scanQueueRef.current = [];
    setScanState(prev => ({ ...prev, status: 'idle', currentTarget: null }));
    addScanLog('Tarama durduruldu.', 'error');
  }, [addScanLog]);

  const startTraffic = useCallback(() => {
    if (!networkRef.current || isTrafficRunning) return;
    setIsTrafficRunning(true);
    trafficTimerRef.current = setInterval(() => {
      const current = networkRef.current;
      if (!current) return;
      const count = 1 + Math.floor(Math.random() * 3);
      const newPackets: SimTrafficPacket[] = [];
      for (let i = 0; i < count; i++) {
        const pkt = generateTrafficPacket(current.devices, trafficProfile, current.aclRules);
        if (pkt) newPackets.push(pkt);
      }
      if (newPackets.length > 0) {
        setTrafficPackets(prev => [...prev.slice(-MAX_TRAFFIC_PACKETS), ...newPackets]);
      }
    }, 400);
  }, [isTrafficRunning, trafficProfile]);

  const stopTraffic = useCallback(() => {
    if (trafficTimerRef.current) clearInterval(trafficTimerRef.current);
    trafficTimerRef.current = null;
    setIsTrafficRunning(false);
  }, []);

  const clearTraffic = useCallback(() => {
    setTrafficPackets([]);
  }, []);

  const setTrafficProfile = useCallback((profile: TrafficProfile) => {
    setTrafficProfileState(profile);
  }, []);

  const addAlert = useCallback((alert: Omit<SimAlert, 'id' | 'timestamp' | 'acknowledged'>) => {
    const newAlert: SimAlert = {
      ...alert,
      id: uid(),
      timestamp: Date.now(),
      acknowledged: false,
    };
    setAlerts(prev => [newAlert, ...prev].slice(0, 100));
  }, []);

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
  }, []);

  const fluctuateDeviceMetrics = useCallback(() => {
    setNetwork(prev => {
      if (!prev) return prev;
      const newSnapshots: SimPerformanceSnapshot[] = [];
      const newAlerts: Omit<SimAlert, 'id' | 'timestamp' | 'acknowledged'>[] = [];

      const updatedDevices = prev.devices.map(d => {
        if (!d.is_online) return d;
        const jitter = (val: number, range: number) =>
          Math.max(0, Math.min(100, val + (Math.random() - 0.5) * range));
        const newCpu = Math.round(jitter(d.cpu_usage, 8));
        const newMem = Math.round(jitter(d.memory_usage, 4));

        newSnapshots.push({ timestamp: Date.now(), deviceId: d.id, cpu_usage: newCpu, memory_usage: newMem });

        if (newCpu > ALERT_CPU_THRESHOLD) {
          newAlerts.push({ deviceId: d.id, deviceHostname: d.hostname, type: 'cpu_high', severity: 'warning', message: `${d.hostname} CPU kullanımı yüksek: ${newCpu}%` });
        }
        if (newMem > ALERT_MEM_THRESHOLD) {
          newAlerts.push({ deviceId: d.id, deviceHostname: d.hostname, type: 'memory_high', severity: 'warning', message: `${d.hostname} RAM kullanımı yüksek: ${newMem}%` });
        }

        return { ...d, cpu_usage: newCpu, memory_usage: newMem, uptime: d.uptime + 60 };
      });

      newAlerts.forEach(a => addAlert(a));

      return {
        ...prev,
        devices: updatedDevices,
        performanceHistory: [...(prev.performanceHistory || []).slice(-MAX_PERFORMANCE_HISTORY), ...newSnapshots],
      };
    });
  }, [addAlert]);

  const addACLRule = useCallback((rule: SimACLRule) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, aclRules: [...(prev.aclRules || []), rule], updatedAt: new Date().toISOString() };
    });
  }, []);

  const updateACLRule = useCallback((id: string, updates: Partial<SimACLRule>) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        aclRules: (prev.aclRules || []).map(r => r.id === id ? { ...r, ...updates } : r),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const removeACLRule = useCallback((id: string) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, aclRules: (prev.aclRules || []).filter(r => r.id !== id), updatedAt: new Date().toISOString() };
    });
  }, []);

  const addVLAN = useCallback((vlan: SimVLAN) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, vlans: [...(prev.vlans || []), vlan], updatedAt: new Date().toISOString() };
    });
  }, []);

  const updateVLAN = useCallback((id: number, updates: Partial<SimVLAN>) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        vlans: (prev.vlans || []).map(v => v.id === id ? { ...v, ...updates } : v),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const removeVLAN = useCallback((id: number) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, vlans: (prev.vlans || []).filter(v => v.id !== id), updatedAt: new Date().toISOString() };
    });
  }, []);

  const addDeviceGroup = useCallback((group: SimDeviceGroup) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, groups: [...(prev.groups || []), group], updatedAt: new Date().toISOString() };
    });
  }, []);

  const updateDeviceGroup = useCallback((id: string, updates: Partial<SimDeviceGroup>) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        groups: (prev.groups || []).map(g => g.id === id ? { ...g, ...updates } : g),
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const removeDeviceGroup = useCallback((id: string) => {
    setNetwork(prev => {
      if (!prev) return prev;
      return { ...prev, groups: (prev.groups || []).filter(g => g.id !== id), updatedAt: new Date().toISOString() };
    });
  }, []);

  const calculateHealthScore = useCallback((): SimNetworkHealthScore | null => {
    const current = networkRef.current;
    if (!current || current.devices.length === 0) return null;

    const details: string[] = [];
    const onlineDevices = current.devices.filter(d => d.is_online);
    const availability = current.devices.length > 0 ? Math.round((onlineDevices.length / current.devices.length) * 100) : 0;

    if (availability < 80) details.push('Çevrimdışı cihaz sayısı yüksek');
    if (availability === 100) details.push('Tüm cihazlar çevrimiçi');

    let totalCpu = 0, totalMem = 0;
    onlineDevices.forEach(d => { totalCpu += d.cpu_usage; totalMem += d.memory_usage; });
    const avgCpu = onlineDevices.length > 0 ? totalCpu / onlineDevices.length : 0;
    const avgMem = onlineDevices.length > 0 ? totalMem / onlineDevices.length : 0;
    const performance = Math.max(0, 100 - Math.round((avgCpu + avgMem) / 2));

    if (avgCpu > 80) details.push('Ortalama CPU kullanımı kritik seviyede');
    if (avgMem > 80) details.push('Ortalama RAM kullanımı kritik seviyede');
    if (avgCpu < 30 && avgMem < 40) details.push('Kaynak kullanımı optimal');

    let security = 100;
    const vulnCount = current.devices.reduce((sum, d) => sum + (d.vulnerabilities?.length || 0), 0);
    if (vulnCount > 0) {
      security -= Math.min(50, vulnCount * 5);
      details.push(`${vulnCount} güvenlik açığı tespit edildi`);
    }
    const defaultSnmpCount = current.devices.filter(d => d.snmp.community === 'public').length;
    if (defaultSnmpCount > 0) {
      security -= Math.min(20, defaultSnmpCount * 2);
      details.push(`${defaultSnmpCount} cihaz varsayılan SNMP community kullanıyor`);
    }
    const telnetCount = current.devices.filter(d => d.services.some(s => s.service_name === 'Telnet' && s.state === 'open')).length;
    if (telnetCount > 0) {
      security -= 10;
      details.push(`${telnetCount} cihazda Telnet açık`);
    }
    security = Math.max(0, security);

    const overall = Math.round((availability * 0.35 + performance * 0.30 + security * 0.35));

    const healthScore: SimNetworkHealthScore = { overall, availability, performance, security, details };
    setNetwork(prev => prev ? { ...prev, healthScore } : prev);
    return healthScore;
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
      if (trafficTimerRef.current) clearInterval(trafficTimerRef.current);
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  }, []);

  return (
    <SimulationContext.Provider value={{
      network, savedNetworks, scanState, trafficPackets, isTrafficRunning,
      trafficProfile, alerts, history, historyIndex,
      createNetwork, loadNetwork, saveNetwork, deleteNetwork, importNetwork, exportNetwork,
      loadTemplate, cloneNetwork,
      addDevice, addDevicesBulk, updateDevice, removeDevice, cloneDevice,
      addConnection, updateConnection, removeConnection,
      startScan, pauseScan, resumeScan, stopScan,
      startTraffic, stopTraffic, clearTraffic, setTrafficProfile,
      fluctuateDeviceMetrics,
      addAlert, acknowledgeAlert, clearAlerts,
      addACLRule, updateACLRule, removeACLRule,
      addVLAN, updateVLAN, removeVLAN,
      addDeviceGroup, updateDeviceGroup, removeDeviceGroup,
      calculateHealthScore,
      undo, redo,
      canUndo: historyIndex >= 0,
      canRedo: historyIndex < history.length - 1,
    }}>
      {children}
    </SimulationContext.Provider>
  );
};

export function useSimulation(): SimulationContextType {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error('useSimulation must be used within SimulationProvider');
  return ctx;
}
