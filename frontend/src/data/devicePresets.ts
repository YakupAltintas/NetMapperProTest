import { DevicePreset } from '../types/simulation';

export const DEVICE_PRESETS: DevicePreset[] = [
  // ─── Network Devices ───
  {
    id: 'cisco-router',
    name: 'Cisco Router',
    category: 'network',
    device_type: 'router',
    vendor: 'Cisco',
    os_family: 'IOS-XE',
    hostname_prefix: 'RTR',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', version: '2.0', state: 'open' },
      { port: 23, protocol: 'tcp', service_name: 'Telnet', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', version: '1.1', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', version: 'v2c', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-orange-400',
    cpu_range: [10, 65],
    memory_range: [30, 75],
    uptime_range: [86400, 8640000],
    interface_count: 8,
    description: 'Cisco ISR/ASR series enterprise router',
  },
  {
    id: 'cisco-switch',
    name: 'Cisco Switch',
    category: 'network',
    device_type: 'switch',
    vendor: 'Cisco',
    os_family: 'IOS',
    hostname_prefix: 'SW',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', version: '2.0', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', version: 'v2c', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-indigo-400',
    cpu_range: [5, 40],
    memory_range: [20, 60],
    uptime_range: [86400, 15000000],
    interface_count: 24,
    description: 'Cisco Catalyst series managed switch',
  },
  {
    id: 'juniper-router',
    name: 'Juniper Router',
    category: 'network',
    device_type: 'router',
    vendor: 'Juniper',
    os_family: 'Junos',
    hostname_prefix: 'JNP',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', version: '2.0', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', version: 'v2c', state: 'open' },
      { port: 830, protocol: 'tcp', service_name: 'NETCONF', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-orange-400',
    cpu_range: [8, 55],
    memory_range: [25, 70],
    uptime_range: [86400, 10000000],
    interface_count: 12,
    description: 'Juniper MX/SRX series router',
  },
  {
    id: 'hp-switch',
    name: 'HP ProCurve Switch',
    category: 'network',
    device_type: 'switch',
    vendor: 'HP',
    os_family: 'ProCurve',
    hostname_prefix: 'HPSW',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', version: 'v2c', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-indigo-400',
    cpu_range: [5, 35],
    memory_range: [15, 50],
    uptime_range: [86400, 20000000],
    interface_count: 48,
    description: 'HP ProCurve/Aruba managed switch',
  },
  {
    id: 'mikrotik-router',
    name: 'MikroTik Router',
    category: 'network',
    device_type: 'router',
    vendor: 'MikroTik',
    os_family: 'RouterOS',
    hostname_prefix: 'MKT',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 8291, protocol: 'tcp', service_name: 'Winbox', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-orange-400',
    cpu_range: [15, 70],
    memory_range: [30, 80],
    uptime_range: [86400, 5000000],
    interface_count: 5,
    description: 'MikroTik RouterBOARD / CCR',
  },

  // ─── Security Devices ───
  {
    id: 'fortigate-firewall',
    name: 'FortiGate Firewall',
    category: 'security',
    device_type: 'firewall',
    vendor: 'Fortinet',
    os_family: 'FortiOS',
    hostname_prefix: 'FGT',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 541, protocol: 'tcp', service_name: 'FortiGate', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-red-400',
    cpu_range: [20, 75],
    memory_range: [35, 85],
    uptime_range: [86400, 8000000],
    interface_count: 10,
    description: 'Fortinet FortiGate next-gen firewall',
  },
  {
    id: 'paloalto-firewall',
    name: 'Palo Alto Firewall',
    category: 'security',
    device_type: 'firewall',
    vendor: 'Palo Alto',
    os_family: 'PAN-OS',
    hostname_prefix: 'PA',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-red-400',
    cpu_range: [25, 70],
    memory_range: [40, 80],
    uptime_range: [86400, 10000000],
    interface_count: 8,
    description: 'Palo Alto Networks next-gen firewall',
  },
  {
    id: 'ubiquiti-ap',
    name: 'Ubiquiti UniFi AP',
    category: 'network',
    device_type: 'access-point',
    vendor: 'Ubiquiti',
    os_family: 'UniFi',
    hostname_prefix: 'UAP',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-sky-400',
    cpu_range: [10, 50],
    memory_range: [20, 60],
    uptime_range: [86400, 5000000],
    interface_count: 2,
    description: 'Ubiquiti UniFi wireless access point',
  },

  // ─── Servers ───
  {
    id: 'linux-server',
    name: 'Linux Server',
    category: 'server',
    device_type: 'server',
    vendor: 'Dell',
    os_family: 'Linux',
    hostname_prefix: 'SRV',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', version: 'OpenSSH 8.9', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', version: 'nginx 1.24', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 3306, protocol: 'tcp', service_name: 'MySQL', version: '8.0', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-blue-400',
    cpu_range: [15, 85],
    memory_range: [30, 90],
    uptime_range: [86400, 30000000],
    interface_count: 4,
    description: 'Dell PowerEdge / Linux server',
  },
  {
    id: 'windows-server',
    name: 'Windows Server',
    category: 'server',
    device_type: 'server',
    vendor: 'HP',
    os_family: 'Windows Server',
    hostname_prefix: 'DC',
    default_services: [
      { port: 135, protocol: 'tcp', service_name: 'MSRPC', state: 'open' },
      { port: 445, protocol: 'tcp', service_name: 'SMB', state: 'open' },
      { port: 3389, protocol: 'tcp', service_name: 'RDP', state: 'open' },
      { port: 53, protocol: 'udp', service_name: 'DNS', state: 'open' },
      { port: 88, protocol: 'tcp', service_name: 'Kerberos', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-blue-400',
    cpu_range: [20, 80],
    memory_range: [40, 90],
    uptime_range: [86400, 15000000],
    interface_count: 4,
    description: 'HP ProLiant / Windows Server (AD/DNS/DHCP)',
  },

  // ─── Endpoints ───
  {
    id: 'windows-desktop',
    name: 'Windows Desktop',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'Dell',
    os_family: 'Windows',
    hostname_prefix: 'PC',
    default_services: [
      { port: 135, protocol: 'tcp', service_name: 'MSRPC', state: 'open' },
      { port: 445, protocol: 'tcp', service_name: 'SMB', state: 'open' },
      { port: 3389, protocol: 'tcp', service_name: 'RDP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-cyan-400',
    cpu_range: [5, 60],
    memory_range: [30, 75],
    uptime_range: [3600, 604800],
    interface_count: 2,
    description: 'Windows workstation / desktop PC',
  },
  {
    id: 'macbook',
    name: 'MacBook',
    category: 'endpoint',
    device_type: 'laptop',
    vendor: 'Apple',
    os_family: 'macOS',
    hostname_prefix: 'MB',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 5900, protocol: 'tcp', service_name: 'VNC', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-cyan-300',
    cpu_range: [5, 55],
    memory_range: [30, 70],
    uptime_range: [3600, 604800],
    interface_count: 2,
    description: 'Apple MacBook Pro/Air',
  },
  {
    id: 'iphone',
    name: 'iPhone',
    category: 'endpoint',
    device_type: 'mobile',
    vendor: 'Apple',
    os_family: 'iOS',
    hostname_prefix: 'iPH',
    default_services: [],
    snmp_community: '',
    icon_color: 'text-green-400',
    cpu_range: [5, 40],
    memory_range: [20, 60],
    uptime_range: [3600, 259200],
    interface_count: 1,
    description: 'Apple iPhone mobile device',
  },
  {
    id: 'ipad-tablet',
    name: 'iPad / Tablet',
    category: 'endpoint',
    device_type: 'mobile',
    vendor: 'Apple',
    os_family: 'iPadOS',
    hostname_prefix: 'iPD',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
    ],
    snmp_community: '',
    icon_color: 'text-green-300',
    cpu_range: [5, 45],
    memory_range: [25, 65],
    uptime_range: [3600, 604800],
    interface_count: 1,
    description: 'Apple iPad veya benzeri tablet',
  },
  {
    id: 'android-phone',
    name: 'Android Telefon',
    category: 'endpoint',
    device_type: 'mobile',
    vendor: 'Samsung',
    os_family: 'Android',
    hostname_prefix: 'AND',
    default_services: [],
    snmp_community: '',
    icon_color: 'text-green-400',
    cpu_range: [5, 50],
    memory_range: [25, 70],
    uptime_range: [3600, 604800],
    interface_count: 1,
    description: 'Samsung / Google Pixel vb. Android akıllı telefon',
  },
  {
    id: 'windows-laptop',
    name: 'Windows Dizüstü',
    category: 'endpoint',
    device_type: 'laptop',
    vendor: 'Lenovo',
    os_family: 'Windows',
    hostname_prefix: 'NB',
    default_services: [
      { port: 135, protocol: 'tcp', service_name: 'MSRPC', state: 'open' },
      { port: 445, protocol: 'tcp', service_name: 'SMB', state: 'open' },
      { port: 3389, protocol: 'tcp', service_name: 'RDP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-cyan-300',
    cpu_range: [8, 65],
    memory_range: [35, 80],
    uptime_range: [3600, 604800],
    interface_count: 2,
    description: 'ThinkPad / IdeaPad vb. Windows dizüstü',
  },
  {
    id: 'linux-workstation',
    name: 'Linux İş İstasyonu',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'Dell',
    os_family: 'Linux',
    hostname_prefix: 'LIN',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', version: 'OpenSSH', state: 'open' },
      { port: 631, protocol: 'tcp', service_name: 'CUPS', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-cyan-400',
    cpu_range: [10, 70],
    memory_range: [30, 85],
    uptime_range: [3600, 1209600],
    interface_count: 2,
    description: 'Ubuntu / Fedora masaüstü kullanıcı istasyonu',
  },
  {
    id: 'developer-workstation',
    name: 'Geliştirici İstasyonu',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'Framework',
    os_family: 'Linux',
    hostname_prefix: 'DEV',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 3000, protocol: 'tcp', service_name: 'Node', state: 'open' },
      { port: 8080, protocol: 'tcp', service_name: 'HTTP-Dev', state: 'open' },
      { port: 5432, protocol: 'tcp', service_name: 'PostgreSQL', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-emerald-400',
    cpu_range: [25, 90],
    memory_range: [50, 95],
    uptime_range: [7200, 2592000],
    interface_count: 2,
    description: 'Yerel geliştirme ortamı (IDE, Docker, veritabanı)',
  },
  {
    id: 'chromebook',
    name: 'Chromebook',
    category: 'endpoint',
    device_type: 'laptop',
    vendor: 'Acer',
    os_family: 'ChromeOS',
    hostname_prefix: 'CB',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
    ],
    snmp_community: '',
    icon_color: 'text-sky-400',
    cpu_range: [5, 55],
    memory_range: [25, 70],
    uptime_range: [3600, 604800],
    interface_count: 2,
    description: 'ChromeOS dizüstü (eğitim / hafif ofis)',
  },
  {
    id: 'thin-client',
    name: 'İnce İstemci',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'Dell',
    os_family: 'ThinOS',
    hostname_prefix: 'TC',
    default_services: [
      { port: 3389, protocol: 'tcp', service_name: 'RDP', state: 'open' },
      { port: 4172, protocol: 'tcp', service_name: 'PCoIP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-slate-400',
    cpu_range: [5, 35],
    memory_range: [15, 45],
    uptime_range: [86400, 2592000],
    interface_count: 1,
    description: 'Wyse / IGEL VDI ince istemci',
  },
  {
    id: 'voip-desk-phone',
    name: 'VoIP Masa Telefonu',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'Cisco',
    os_family: 'IP Phone',
    hostname_prefix: 'VOIP',
    default_services: [
      { port: 5060, protocol: 'udp', service_name: 'SIP', state: 'open' },
      { port: 5061, protocol: 'tcp', service_name: 'SIP-TLS', state: 'open' },
    ],
    snmp_community: '',
    icon_color: 'text-lime-400',
    cpu_range: [5, 25],
    memory_range: [10, 35],
    uptime_range: [86400, 7776000],
    interface_count: 1,
    description: 'Cisco / Yealink SIP masa telefonu',
  },
  {
    id: 'pos-terminal',
    name: 'POS / Kiosk',
    category: 'endpoint',
    device_type: 'desktop',
    vendor: 'HP',
    os_family: 'Windows IoT',
    hostname_prefix: 'POS',
    default_services: [
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 9100, protocol: 'tcp', service_name: 'JetDirect', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-violet-400',
    cpu_range: [15, 55],
    memory_range: [25, 60],
    uptime_range: [86400, 15552000],
    interface_count: 2,
    description: 'Satış noktası terminali veya kiosk',
  },
  {
    id: 'linux-laptop',
    name: 'Linux Dizüstü',
    category: 'endpoint',
    device_type: 'laptop',
    vendor: 'System76',
    os_family: 'Linux',
    hostname_prefix: 'LNX',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-teal-300',
    cpu_range: [10, 65],
    memory_range: [35, 80],
    uptime_range: [3600, 604800],
    interface_count: 2,
    description: 'Linux taşınabilir geliştirici / güç kullanıcı dizüstüsü',
  },

  // ─── IoT & Peripherals ───
  {
    id: 'ip-camera',
    name: 'IP Camera',
    category: 'iot',
    device_type: 'camera',
    vendor: 'Hikvision',
    os_family: 'Embedded Linux',
    hostname_prefix: 'CAM',
    default_services: [
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 554, protocol: 'tcp', service_name: 'RTSP', state: 'open' },
      { port: 8000, protocol: 'tcp', service_name: 'SDK', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-pink-400',
    cpu_range: [20, 70],
    memory_range: [40, 80],
    uptime_range: [86400, 5000000],
    interface_count: 1,
    description: 'Hikvision / Dahua IP security camera',
  },
  {
    id: 'network-printer',
    name: 'Network Printer',
    category: 'iot',
    device_type: 'printer',
    vendor: 'HP',
    os_family: 'Embedded',
    hostname_prefix: 'PRN',
    default_services: [
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 515, protocol: 'tcp', service_name: 'LPD', state: 'open' },
      { port: 631, protocol: 'tcp', service_name: 'IPP', state: 'open' },
      { port: 9100, protocol: 'tcp', service_name: 'JetDirect', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-gray-400',
    cpu_range: [5, 30],
    memory_range: [10, 40],
    uptime_range: [86400, 2000000],
    interface_count: 1,
    description: 'HP LaserJet / network printer',
  },
  {
    id: 'iot-sensor',
    name: 'IoT Sensor',
    category: 'iot',
    device_type: 'iot-sensor',
    vendor: 'Generic',
    os_family: 'Embedded',
    hostname_prefix: 'SENSOR',
    default_services: [
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
    ],
    snmp_community: '',
    icon_color: 'text-teal-400',
    cpu_range: [2, 20],
    memory_range: [5, 25],
    uptime_range: [86400, 2000000],
    interface_count: 1,
    description: 'Generic IoT sensor (temperature, humidity, motion)',
  },

  // ─── Storage Devices ───
  {
    id: 'synology-nas',
    name: 'Synology NAS',
    category: 'storage',
    device_type: 'storage',
    vendor: 'Synology',
    os_family: 'DSM',
    hostname_prefix: 'NAS',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 5000, protocol: 'tcp', service_name: 'DSM', state: 'open' },
      { port: 445, protocol: 'tcp', service_name: 'SMB', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-amber-400',
    cpu_range: [10, 50],
    memory_range: [20, 60],
    uptime_range: [86400, 15000000],
    interface_count: 4,
    description: 'Synology DiskStation NAS storage',
  },
  {
    id: 'san-storage',
    name: 'SAN Storage',
    category: 'storage',
    device_type: 'storage',
    vendor: 'Dell',
    os_family: 'Storage OS',
    hostname_prefix: 'SAN',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 3260, protocol: 'tcp', service_name: 'iSCSI', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-amber-400',
    cpu_range: [15, 45],
    memory_range: [25, 55],
    uptime_range: [86400, 30000000],
    interface_count: 8,
    description: 'Dell EqualLogic / PowerVault SAN storage',
  },
  {
    id: 'load-balancer',
    name: 'Load Balancer',
    category: 'network',
    device_type: 'load-balancer',
    vendor: 'F5',
    os_family: 'TMOS',
    hostname_prefix: 'LB',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 80, protocol: 'tcp', service_name: 'HTTP', state: 'open' },
      { port: 161, protocol: 'udp', service_name: 'SNMP', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-purple-400',
    cpu_range: [20, 70],
    memory_range: [30, 75],
    uptime_range: [86400, 15000000],
    interface_count: 8,
    description: 'F5 BIG-IP load balancer / ADC',
  },
  {
    id: 'vpn-concentrator',
    name: 'VPN Concentrator',
    category: 'security',
    device_type: 'vpn',
    vendor: 'Cisco',
    os_family: 'ASA',
    hostname_prefix: 'VPN',
    default_services: [
      { port: 22, protocol: 'tcp', service_name: 'SSH', state: 'open' },
      { port: 443, protocol: 'tcp', service_name: 'HTTPS', state: 'open' },
      { port: 500, protocol: 'udp', service_name: 'IKE', state: 'open' },
      { port: 4500, protocol: 'udp', service_name: 'IPSec-NAT', state: 'open' },
    ],
    snmp_community: 'public',
    icon_color: 'text-red-400',
    cpu_range: [15, 65],
    memory_range: [25, 70],
    uptime_range: [86400, 10000000],
    interface_count: 4,
    description: 'Cisco ASA / AnyConnect VPN concentrator',
  },
];

export const PRESET_CATEGORIES = [
  { id: 'network' as const, label: 'Ağ Cihazları', color: 'text-orange-400' },
  { id: 'security' as const, label: 'Güvenlik', color: 'text-red-400' },
  { id: 'server' as const, label: 'Sunucular', color: 'text-blue-400' },
  { id: 'endpoint' as const, label: 'Uç Noktalar', color: 'text-cyan-400' },
  { id: 'iot' as const, label: 'IoT & Çevre Birimleri', color: 'text-pink-400' },
  { id: 'storage' as const, label: 'Depolama', color: 'text-amber-400' },
];

export function generateMac(): string {
  const hex = () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
  return `${hex()}:${hex()}:${hex()}:${hex()}:${hex()}:${hex()}`.toUpperCase();
}

export function validateIp(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every(p => {
    const n = Number(p);
    return !isNaN(n) && n >= 0 && n <= 255 && String(n) === p;
  });
}

export function validateMac(mac: string): boolean {
  return /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(mac);
}

export function isIpInSubnet(ip: string, subnet: string): boolean {
  const [base, maskStr] = subnet.split('/');
  const mask = parseInt(maskStr, 10);
  if (isNaN(mask) || mask < 0 || mask > 32) return false;

  const ipNum = ipToNumber(ip);
  const baseNum = ipToNumber(base);
  const maskNum = (~0 << (32 - mask)) >>> 0;

  return (ipNum & maskNum) === (baseNum & maskNum);
}

export function ipToNumber(ip: string): number {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export function numberToIp(num: number): string {
  return `${(num >>> 24) & 255}.${(num >>> 16) & 255}.${(num >>> 8) & 255}.${num & 255}`;
}

/** İlk ve son kullanılabilir host adresi (ağ ve broadcast hariç). */
export function getHostBoundsFromCidr(subnet: string): { first: number; last: number } | null {
  const [base, maskStr] = subnet.split('/');
  const mask = parseInt(maskStr, 10);
  if (isNaN(mask) || mask < 8 || mask > 30) return null;
  if (!validateIp(base)) return null;
  const baseNum = ipToNumber(base);
  const maskNum = (~0 << (32 - mask)) >>> 0;
  const networkAddr = (baseNum & maskNum) >>> 0;
  const broadcastAddr = (networkAddr | (~maskNum >>> 0)) >>> 0;
  return { first: networkAddr + 1, last: broadcastAddr - 1 };
}

/**
 * Subnette atanabilir IP listesi (sıralı). İsteğe bağlı IP aralığı ile kısıtlanır.
 */
export function listAssignableIps(
  subnet: string,
  range: { start?: string; end?: string } | undefined,
  reserved: Iterable<string>,
): string[] {
  const taken = new Set(reserved);
  const bounds = getHostBoundsFromCidr(subnet);

  const filterFlat = (ips: string[]): string[] => {
    let out = ips.filter(ip => !taken.has(ip));
    if (range?.start && validateIp(range.start)) {
      const n0 = ipToNumber(range.start);
      out = out.filter(ip => ipToNumber(ip) >= n0);
    }
    if (range?.end && validateIp(range.end)) {
      const n1 = ipToNumber(range.end);
      out = out.filter(ip => ipToNumber(ip) <= n1);
    }
    return out.sort((a, b) => ipToNumber(a) - ipToNumber(b));
  };

  if (!bounds || bounds.first > bounds.last) {
    const basePart = subnet.split('/')[0];
    const parts = basePart.split('.').map(Number);
    if (parts.length !== 4 || parts.some(p => isNaN(p) || p < 0 || p > 255)) return [];
    const ips: string[] = [];
    for (let fourth = 1; fourth <= 254; fourth++) {
      const ip = `${parts[0]}.${parts[1]}.${parts[2]}.${fourth}`;
      if (taken.has(ip)) continue;
      ips.push(ip);
    }
    return filterFlat(ips);
  }

  let lo = bounds.first;
  let hi = bounds.last;
  if (range?.start && validateIp(range.start) && isIpInSubnet(range.start, subnet)) {
    lo = Math.max(lo, ipToNumber(range.start));
  }
  if (range?.end && validateIp(range.end) && isIpInSubnet(range.end, subnet)) {
    hi = Math.min(hi, ipToNumber(range.end));
  }
  if (lo > hi) return [];

  const out: string[] = [];
  for (let n = lo; n <= hi; n++) {
    const ip = numberToIp(n);
    if (!taken.has(ip)) out.push(ip);
  }
  return out;
}

export const BULK_DEVICE_MAX = 500;

export function createDeviceFromPresetWithIp(
  preset: DevicePreset,
  subnet: string,
  ip: string,
  batchIndex: number,
  position: { x: number; y: number },
): import('../types/simulation').SimDevice {
  const idx = batchIndex + 1;
  const rng = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
  return {
    id: nextDeviceId(),
    ip,
    mac: generateMac(),
    hostname: `${preset.hostname_prefix}-${String(idx).padStart(3, '0')}`,
    vendor: preset.vendor,
    os_family: preset.os_family,
    device_type: preset.device_type,
    is_online: Math.random() > 0.08,
    services: preset.default_services.map(s => ({ ...s })),
    snmp: { community: preset.snmp_community, version: 'v2c' },
    position,
    subnet,
    cpu_usage: rng(preset.cpu_range[0], preset.cpu_range[1]),
    memory_usage: rng(preset.memory_range[0], preset.memory_range[1]),
    uptime: rng(preset.uptime_range[0], preset.uptime_range[1]),
    interface_count: preset.interface_count,
  };
}

export function createBulkDevicesFromPresets(options: {
  presetIds: string[];
  count: number;
  subnet: string;
  existingIps: string[];
  ipRange?: { start?: string; end?: string };
}): { devices: import('../types/simulation').SimDevice[]; error?: string } {
  const presets = options.presetIds
    .map(id => DEVICE_PRESETS.find(p => p.id === id))
    .filter((p): p is DevicePreset => !!p);
  if (presets.length === 0) return { devices: [], error: 'En az bir cihaz şablonu seçin' };
  if (options.count < 1 || options.count > BULK_DEVICE_MAX) {
    return { devices: [], error: `Adet 1–${BULK_DEVICE_MAX} arasında olmalıdır` };
  }

  const pool = listAssignableIps(options.subnet, options.ipRange, options.existingIps);
  if (pool.length < options.count) {
    return {
      devices: [],
      error: `Yetersiz boş IP: aralıkta ${pool.length} adres var, ${options.count} cihaz isteniyor`,
    };
  }

  const cols = Math.min(12, Math.max(4, Math.ceil(Math.sqrt(options.count))));
  const devices: import('../types/simulation').SimDevice[] = [];

  for (let i = 0; i < options.count; i++) {
    const preset = presets[i % presets.length];
    const ip = pool[i];
    const row = Math.floor(i / cols);
    const col = i % cols;
    const position = { x: 60 + col * 170, y: 60 + row * 130 };
    devices.push(createDeviceFromPresetWithIp(preset, options.subnet, ip, i, position));
  }
  return { devices };
}

export function generateIpInSubnet(subnet: string, existingIps: string[]): string {
  const [base, maskStr] = subnet.split('/');
  const mask = parseInt(maskStr, 10);

  if (isNaN(mask) || mask < 8 || mask > 30) {
    const parts = base.split('.').map(Number);
    for (let i = 2; i < 254; i++) {
      const ip = `${parts[0]}.${parts[1]}.${parts[2]}.${i}`;
      if (!existingIps.includes(ip)) return ip;
    }
    return `${parts[0]}.${parts[1]}.${parts[2]}.${Math.floor(Math.random() * 252) + 2}`;
  }

  const baseNum = ipToNumber(base);
  const maskNum = (~0 << (32 - mask)) >>> 0;
  const networkAddr = (baseNum & maskNum) >>> 0;
  const broadcastAddr = (networkAddr | (~maskNum >>> 0)) >>> 0;
  const hostMin = networkAddr + 1;
  const hostMax = broadcastAddr - 1;

  for (let addr = hostMin + 1; addr <= hostMax; addr++) {
    const ip = numberToIp(addr);
    if (!existingIps.includes(ip)) return ip;
  }

  const range = hostMax - hostMin;
  const randomOffset = Math.floor(Math.random() * range) + 1;
  return numberToIp(hostMin + randomOffset);
}

let _deviceCounter = 0;
export function nextDeviceId(): string {
  _deviceCounter++;
  return `sim-dev-${Date.now()}-${_deviceCounter}`;
}

export function createDeviceFromPreset(
  preset: DevicePreset,
  subnet: string,
  existingIps: string[],
  index?: number,
): import('../types/simulation').SimDevice {
  const ip = generateIpInSubnet(subnet, existingIps);
  const idx = index ?? Math.floor(Math.random() * 99) + 1;
  const rng = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

  return {
    id: nextDeviceId(),
    ip,
    mac: generateMac(),
    hostname: `${preset.hostname_prefix}-${String(idx).padStart(2, '0')}`,
    vendor: preset.vendor,
    os_family: preset.os_family,
    device_type: preset.device_type,
    is_online: Math.random() > 0.08,
    services: [...preset.default_services],
    snmp: { community: preset.snmp_community, version: 'v2c' },
    position: { x: 0, y: 0 },
    subnet,
    cpu_usage: rng(preset.cpu_range[0], preset.cpu_range[1]),
    memory_usage: rng(preset.memory_range[0], preset.memory_range[1]),
    uptime: rng(preset.uptime_range[0], preset.uptime_range[1]),
    interface_count: preset.interface_count,
  };
}
