export interface Device {
  id: number;
  organization_id: number;
  site_id?: number;
  segment_id?: number;
  ip: string;
  mac?: string;
  hostname?: string;
  vendor?: string;
  os_family?: string;
  os_accuracy?: number;
  device_type: string;
  is_online: boolean;
  last_seen: string;
  first_seen: string;
  services?: Service[];
}

export interface Service {
  id: number;
  device_id: number;
  port: number;
  protocol: string;
  service_name: string;
  version?: string;
  state: string;
}
