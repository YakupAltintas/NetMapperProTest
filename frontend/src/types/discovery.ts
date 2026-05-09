export interface DiscoveryStatusResponse {
  status: 'idle' | 'running' | 'paused' | 'finished';
  unknown_devices: string[];
}

export interface LogEntry {
  msg: string;
  type: 'info' | 'success' | 'warning' | 'error';
  time: string;
}

export interface CredentialPayload {
  community?: string;
  username?: string;
  auth_key?: string;
  priv_key?: string;
  version?: number;
  connection_type?: string;
}

export interface ScopePayload {
  site_id?: number;
  segment_id?: number;
  scan_scope: 'organization' | 'site' | 'segment';
}

export interface ScopeSegment {
  id: number;
  name: string;
  network_range: string | null;
  vlan_id: number | null;
  gateway_ip: string | null;
}

export interface ScopeSite {
  id: number;
  name: string;
  site_type: string | null;
  segments: ScopeSegment[];
}

export interface DiscoveryContextType {
  isDiscovering: boolean;
  isScannerRunning: boolean;
  setIsScannerRunning: (running: boolean) => void;
  discoveryStatus: 'idle' | 'running' | 'paused' | 'finished';
  unknownDevice: string | null;
  unknownDevicesList: string[];
  logs: LogEntry[];
  addLog: (msg: string, type?: LogEntry['type']) => void;
  startDiscovery: (seedIp: string, creds?: CredentialPayload, scope?: ScopePayload) => Promise<void>;
  stopDiscovery: () => Promise<void>;
  resumeDiscovery: () => Promise<void>;
  validateCredential: (ip: string, password?: string, username?: string, connectionType?: string) => Promise<boolean>;
  resolveDevice: (ip: string, password?: string, username?: string) => Promise<boolean>;
  setDiscoveryStatus: (status: 'idle' | 'running' | 'paused' | 'finished') => void;
  setUnknownDevice: (device: string | null) => void;
}

