import React, { ReactNode } from 'react';
import { 
  Smartphone, Server, Printer, Router, Monitor, Database,
  Wifi, Shield, Video, HardDrive, Laptop, ServerCog
} from 'lucide-react';
import { Device } from '../types/network';

export const determineDeviceType = (dev: Partial<Device>): string => {
    let type = dev.device_type;
    
    if (!type || type === 'generic' || type === 'unknown') {
        const os = (dev.os_family || '').toLowerCase();
        const vendor = (dev.vendor || '').toLowerCase();
        const hostname = (dev.hostname || '').toLowerCase();
        
        // Network Devices
        if (vendor.includes('cisco') || vendor.includes('juniper') || vendor.includes('huawei') || vendor.includes('mikrotik')) {
            if (os.includes('switch') || hostname.includes('sw') || hostname.includes('switch')) return 'switch';
            return 'router';
        }
        if (os.includes('switch')) return 'switch';
        
        if (vendor.includes('fortinet') || vendor.includes('palo alto') || hostname.includes('fw') || hostname.includes('firewall')) return 'firewall';
        if (vendor.includes('ubiquiti') || vendor.includes('aruba') || hostname.includes('ap') || hostname.includes('wifi')) return 'access-point';

        // Servers
        if (os.includes('server') || hostname.includes('srv') || hostname.includes('dc') || hostname.includes('db')) return 'server';
        if (vendor.includes('vmware') || vendor.includes('proxmox') || os.includes('esxi')) return 'server';
        if (os.includes('linux')) {
             if (!hostname.includes('pc') && !hostname.includes('desk') && !hostname.includes('nb') && !hostname.includes('laptop')) {
                 return 'server';
             }
        }

        // Endpoints
        if (os.includes('windows')) return 'desktop';
        if (vendor.includes('apple') || os.includes('macos')) return 'laptop';
        if (os.includes('android') || os.includes('ios') || vendor.includes('samsung') || vendor.includes('xiaomi')) return 'mobile';
        
        // Printers
        if (vendor.includes('hp') || vendor.includes('canon') || vendor.includes('epson') || vendor.includes('xerox')) {
             if (!os.includes('windows')) return 'printer'; 
        }
        
        // Hostname bazlı son kontroller
        if (hostname.includes('pc') || hostname.includes('desktop')) return 'desktop';
        if (hostname.includes('laptop') || hostname.includes('notebook')) return 'laptop';
        if (hostname.includes('iphone') || hostname.includes('ipad') || hostname.includes('galaxy')) return 'mobile';
        if (hostname.includes('printer') || hostname.includes('yazici')) return 'printer';
        if (hostname.includes('cam') || hostname.includes('kamera')) return 'camera';

        return 'desktop';
    }
    
    return type;
};

export const getDeviceIcon = (type: string | undefined): ReactNode => {
    const lowerType = (type || 'generic').toLowerCase();

    if (lowerType.includes('router') || lowerType.includes('gateway')) return <Router size={24} className="text-orange-400" />;
    if (lowerType.includes('switch')) return <ServerCog size={24} className="text-indigo-400" />;
    if (lowerType.includes('firewall')) return <Shield size={24} className="text-red-400" />;
    if (lowerType.includes('ap') || lowerType.includes('wlan') || lowerType.includes('wifi')) return <Wifi size={24} className="text-sky-400" />;
    
    if (lowerType.includes('server')) return <Server size={24} className="text-blue-400" />;
    if (lowerType.includes('database') || lowerType.includes('sql')) return <Database size={24} className="text-yellow-400" />;
    if (lowerType.includes('storage') || lowerType.includes('nas')) return <HardDrive size={24} className="text-purple-400" />;
    
    if (lowerType.includes('printer')) return <Printer size={24} className="text-gray-400" />;
    if (lowerType.includes('camera') || lowerType.includes('ipcam')) return <Video size={24} className="text-pink-400" />;
    
    if (lowerType.includes('mobile') || lowerType.includes('android') || lowerType.includes('ios') || lowerType.includes('phone')) 
        return <Smartphone size={24} className="text-green-400" />;
    
    if (lowerType.includes('laptop')) return <Laptop size={24} className="text-cyan-300" />;

    // Varsayılan (Desktop/PC)
    return <Monitor size={24} className="text-cyan-400" />;
};

