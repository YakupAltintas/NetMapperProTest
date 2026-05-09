export interface SimService {
  port: number;
  protocol: 'tcp' | 'udp';
  service_name: string;
  version?: string;
  state: 'open' | 'closed' | 'filtered';
}

export interface SimVulnerability {
  id: string;
  cve: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  description: string;
  affectedService: string;
  affectedPort: number;
  cvss: number;
  remediation?: string;
}

export interface SimAlert {
  id: string;
  timestamp: number;
  deviceId: string;
  deviceHostname: string;
  type: 'device_down' | 'device_up' | 'cpu_high' | 'memory_high' | 'scan_complete' | 'vulnerability_found' | 'packet_loss' | 'latency_high';
  severity: 'critical' | 'warning' | 'info';
  message: string;
  acknowledged: boolean;
}

export interface SimACLRule {
  id: string;
  name: string;
  sourceDeviceId: string;
  destDeviceId: string;
  action: 'allow' | 'deny';
  protocol: 'tcp' | 'udp' | 'icmp' | 'any';
  port?: number;
  enabled: boolean;
}

export interface SimVLAN {
  id: number;
  name: string;
  subnet: string;
  color: string;
  deviceIds: string[];
}

export interface SimDeviceGroup {
  id: string;
  name: string;
  color: string;
  deviceIds: string[];
  collapsed: boolean;
}

export interface SimPerformanceSnapshot {
  timestamp: number;
  deviceId: string;
  cpu_usage: number;
  memory_usage: number;
}

export interface SimDevice {
  id: string;
  ip: string;
  mac: string;
  hostname: string;
  vendor: string;
  os_family: string;
  device_type: string;
  is_online: boolean;
  services: SimService[];
  snmp: { community: string; version: 'v2c' | 'v3' };
  position: { x: number; y: number };
  subnet: string;
  cpu_usage: number;
  memory_usage: number;
  uptime: number;
  interface_count: number;
  description?: string;
  vlan?: number;
  vulnerabilities?: SimVulnerability[];
  groupId?: string;
}

export interface SimConnection {
  id: string;
  sourceId: string;
  targetId: string;
  protocol: 'ethernet' | 'fiber' | 'wireless';
  bandwidth: string;
  latency: number;
  packetLoss?: number;
  jitter?: number;
  status?: 'healthy' | 'degraded' | 'down';
}

export interface SimNetworkHealthScore {
  overall: number;
  availability: number;
  performance: number;
  security: number;
  details: string[];
}

export interface SimNetwork {
  id: string;
  name: string;
  description: string;
  devices: SimDevice[];
  connections: SimConnection[];
  subnets: string[];
  createdAt: string;
  updatedAt: string;
  vlans?: SimVLAN[];
  groups?: SimDeviceGroup[];
  aclRules?: SimACLRule[];
  alerts?: SimAlert[];
  healthScore?: SimNetworkHealthScore;
  performanceHistory?: SimPerformanceSnapshot[];
}

export interface SimTemplate {
  id: string;
  name: string;
  description: string;
  category: 'small-office' | 'enterprise' | 'datacenter' | 'iot' | 'isp' | 'custom';
  deviceCount: number;
  connectionCount: number;
  icon: string;
  color: string;
  network: Omit<SimNetwork, 'id' | 'createdAt' | 'updatedAt'>;
  isCustom?: boolean;
}

export interface SimTrafficPacket {
  id: string;
  timestamp: number;
  sourceIp: string;
  destIp: string;
  sourcePort: number;
  destPort: number;
  protocol: 'TCP' | 'UDP' | 'ICMP' | 'HTTP' | 'DNS' | 'ARP' | 'HTTPS' | 'SSH';
  size: number;
  ttl: number;
  info: string;
  dropped?: boolean;
  blocked?: boolean;
}

export type SimScanType = 'quick' | 'full' | 'os-detection' | 'vulnerability' | 'stealth';

export interface SimScanState {
  status: 'idle' | 'scanning' | 'paused' | 'completed';
  progress: number;
  discoveredDevices: string[];
  currentTarget: string | null;
  logs: SimScanLog[];
  startedAt: number | null;
  scanType: SimScanType;
  vulnerabilitiesFound?: SimVulnerability[];
}

export interface SimScanLog {
  id: string;
  timestamp: number;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export type DevicePresetCategory = 'network' | 'server' | 'endpoint' | 'security' | 'iot' | 'storage';

export interface DevicePreset {
  id: string;
  name: string;
  category: DevicePresetCategory;
  device_type: string;
  vendor: string;
  os_family: string;
  hostname_prefix: string;
  default_services: SimService[];
  snmp_community: string;
  icon_color: string;
  cpu_range: [number, number];
  memory_range: [number, number];
  uptime_range: [number, number];
  interface_count: number;
  description: string;
}

export type TrafficProfile = 'random' | 'office' | 'database' | 'iot-telemetry' | 'ddos-attack' | 'web-heavy';

export interface HistoryEntry {
  type: 'add_device' | 'add_devices_bulk' | 'remove_device' | 'update_device' | 'add_connection' | 'remove_connection' | 'update_connection';
  data: any;
  reverseData: any;
  timestamp: number;
}
