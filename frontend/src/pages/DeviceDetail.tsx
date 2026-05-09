import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Activity, Globe, Shield, Clock, Server, Hash, Tag, Network } from 'lucide-react';
import { motion } from 'framer-motion';
import { API_ENDPOINTS } from '../config';
import { useToast } from '../context/ToastContext';
import { formatUptime, formatDescription } from '../utils/formatters';
import { determineDeviceType, getDeviceIcon } from '../utils/deviceHelpers';
import { Device, Service } from '../types/network';
import Breadcrumb from '../components/ui/Breadcrumb';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';

interface DeviceDetailData extends Device {
    services: Service[];
    snmp_info?: {
        sys_descr?: string;
        sys_object_id?: string;
        uptime?: string;
        contact?: string;
        location?: string;
    };
    interfaces?: any[];
    monitors?: any[];
    cpu_usage?: number;
    memory_usage?: number;
}

const DeviceDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const toast = useToast();

    const [device, setDevice] = useState<DeviceDetailData | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'overview' | 'interfaces' | 'monitors'>('overview');

    useEffect(() => {
        const fetchDeviceDetail = async () => {
            try {
                const res = await axios.get<DeviceDetailData>(`${API_ENDPOINTS.DEVICES}/${id}/details`);
                setDevice(res.data);
            } catch {
                toast.error("Cihaz detayları alınamadı.");
                navigate('/devices');
            } finally {
                setLoading(false);
            }
        };

        if (id) fetchDeviceDetail();
    }, [id, navigate, toast]);

    if (loading) {
        return (
            <div className="p-8 space-y-6">
                <div className="flex items-center gap-4">
                    <Skeleton className="w-12 h-12 rounded-xl" />
                    <div className="space-y-2">
                        <Skeleton className="h-6 w-48" />
                        <Skeleton className="h-4 w-64" />
                    </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <Skeleton className="h-64 rounded-xl" />
                    <Skeleton className="h-64 rounded-xl lg:col-span-2" />
                </div>
            </div>
        );
    }

    if (!device) return null;

    const deviceType = determineDeviceType(device);

    const tabItems = [
        { key: 'overview' as const, label: 'Genel Bakış' },
        { key: 'interfaces' as const, label: 'Arayüzler' },
        { key: 'monitors' as const, label: 'Monitörler' },
    ];

    return (
        <div className="p-8 h-full overflow-y-auto bg-slate-950 text-slate-200">
            <Breadcrumb items={[
                { label: 'Cihazlar', path: '/devices' },
                { label: device.hostname || device.ip }
            ]} />

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
            >
                <div className="flex items-center gap-4 mb-8">
                    <div className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/50 shadow-lg group-hover:scale-105 transition-transform">
                        {getDeviceIcon(deviceType)}
                    </div>
                    <div className="flex-1">
                        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                            {device.hostname || device.ip}
                            <span className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${
                                device.is_online
                                    ? 'bg-emerald-900/30 text-emerald-400 border-emerald-500/30'
                                    : 'bg-red-900/30 text-red-400 border-red-500/30'
                            }`}>
                                {device.is_online ? 'Online' : 'Offline'}
                            </span>
                        </h1>
                        <div className="flex items-center gap-4 text-sm text-slate-400 mt-1.5">
                            <span className="font-mono text-cyan-400 bg-cyan-900/15 px-2 py-0.5 rounded-lg">{device.ip}</span>
                            <span className="flex items-center gap-1"><Hash size={14} /> {device.mac || '-'}</span>
                            <span className="flex items-center gap-1"><Tag size={14} /> {device.vendor || 'Unknown'}</span>
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <button
                            onClick={() => navigate('/devices')}
                            className="px-4 py-2 bg-slate-800/60 hover:bg-slate-700/60 border border-slate-700/50 rounded-xl text-sm font-medium transition-all duration-200 active:scale-95"
                        >
                            Geri Dön
                        </button>
                        <button className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-sm font-medium shadow-lg transition-all duration-200 active:scale-95">
                            Taramayı Yenile
                        </button>
                    </div>
                </div>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="space-y-6">
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1, duration: 0.3 }}
                        className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-5 shadow-lg backdrop-blur-sm"
                    >
                        <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-slate-800/50 pb-2">
                            Sistem Bilgisi
                        </h3>
                        <div className="space-y-3 text-sm">
                            {[
                                ['OS Ailesi', device.os_family || '-'],
                                ['Doğruluk', `%${device.os_accuracy}`],
                                ['Cihaz Tipi', device.device_type],
                                ['İlk Görülme', new Date(device.first_seen).toLocaleString()],
                                ['Son Görülme', new Date(device.last_seen).toLocaleString()],
                            ].map(([label, value]) => (
                                <div key={label} className="flex justify-between items-center group/row hover:bg-slate-800/30 -mx-2 px-2 py-1 rounded-lg transition-colors">
                                    <span className="text-slate-500">{label}</span>
                                    <span className="text-slate-200 text-xs capitalize">{value}</span>
                                </div>
                            ))}
                        </div>
                    </motion.div>

                    {device.snmp_info && (
                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.2, duration: 0.3 }}
                            className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-5 shadow-lg backdrop-blur-sm"
                        >
                            <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 border-b border-slate-800/50 pb-2 flex items-center gap-2">
                                <Activity size={16} className="text-cyan-400" /> SNMP Detayları
                            </h3>
                            <div className="space-y-4 text-sm">
                                <div>
                                    <span className="text-slate-500 block mb-1 text-xs">Uptime</span>
                                    <div className="text-cyan-300 font-mono bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/50">
                                        {formatUptime(device.snmp_info.uptime)}
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <span className="text-slate-500 block mb-1 text-xs flex items-center gap-1"><Shield size={12} /> Admin</span>
                                        <span className="text-slate-200 truncate block" title={device.snmp_info.contact}>{device.snmp_info.contact || '-'}</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-500 block mb-1 text-xs flex items-center gap-1"><Globe size={12} /> Konum</span>
                                        <span className="text-slate-200 truncate block" title={device.snmp_info.location}>{device.snmp_info.location || '-'}</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="text-slate-500 block mb-1 text-xs">Açıklama</span>
                                    <p className="text-slate-400 text-xs bg-slate-950/30 p-2.5 rounded-lg max-h-24 overflow-y-auto scrollbar-thin">
                                        {formatDescription(device.snmp_info.sys_descr)}
                                    </p>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15, duration: 0.3 }}
                    className="lg:col-span-2"
                >
                    <div className="flex gap-1 mb-4 border-b border-slate-800/50">
                        {tabItems.map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setActiveTab(tab.key)}
                                className={`relative px-4 py-2.5 text-sm font-medium transition-colors duration-200 ${
                                    activeTab === tab.key
                                        ? 'text-cyan-400'
                                        : 'text-slate-500 hover:text-slate-300'
                                }`}
                            >
                                {tab.label}
                                {activeTab === tab.key && (
                                    <motion.div
                                        layoutId="activeDeviceTab"
                                        className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400"
                                    />
                                )}
                            </button>
                        ))}
                    </div>

                    <div className="bg-slate-900/60 border border-slate-800/50 rounded-xl p-6 min-h-[400px] backdrop-blur-sm">
                        {activeTab === 'overview' && (
                            <div className="space-y-6">
                                <div>
                                    <h4 className="text-white font-bold mb-3 flex items-center gap-2">
                                        <Server size={16} /> Açık Servisler
                                    </h4>
                                    {device.services && device.services.length > 0 ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                            {device.services.map((svc, i) => (
                                                <div key={i} className="bg-slate-950/50 p-3 rounded-xl border border-slate-800/50 flex items-center justify-between hover:border-slate-700/50 transition-colors group">
                                                    <div>
                                                        <div className="text-cyan-400 font-bold text-sm">{svc.service_name}</div>
                                                        <div className="text-slate-500 text-xs">{svc.protocol}</div>
                                                    </div>
                                                    <div className="bg-slate-800/60 px-2.5 py-1 rounded-lg text-slate-300 font-mono text-xs group-hover:bg-slate-700/60 transition-colors">
                                                        :{svc.port}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <EmptyState
                                            icon={Server}
                                            title="Açık Port Bulunamadı"
                                            description="Bu cihazda açık port bulunamadı veya henüz taranmadı."
                                        />
                                    )}
                                </div>

                                {(typeof device.cpu_usage === 'number' || typeof device.memory_usage === 'number') && (
                                    <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-800/50">
                                        {typeof device.cpu_usage === 'number' && (
                                            <div className="bg-slate-950/30 p-4 rounded-xl border border-slate-800/50 text-center group hover:border-cyan-500/20 transition-colors">
                                                <div className="text-slate-400 text-xs uppercase mb-2 font-medium">CPU Kullanımı</div>
                                                <div className="text-2xl font-bold text-cyan-400">%{device.cpu_usage}</div>
                                                <div className="w-full bg-slate-800 h-2 mt-3 rounded-full overflow-hidden">
                                                    <motion.div
                                                        initial={{ width: 0 }}
                                                        animate={{ width: `${device.cpu_usage}%` }}
                                                        transition={{ delay: 0.3, duration: 0.8, ease: 'easeOut' }}
                                                        className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full rounded-full"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                        {typeof device.memory_usage === 'number' && (
                                            <div className="bg-slate-950/30 p-4 rounded-xl border border-slate-800/50 text-center group hover:border-purple-500/20 transition-colors">
                                                <div className="text-slate-400 text-xs uppercase mb-2 font-medium">RAM Kullanımı</div>
                                                <div className="text-2xl font-bold text-purple-400">%{device.memory_usage}</div>
                                                <div className="w-full bg-slate-800 h-2 mt-3 rounded-full overflow-hidden">
                                                    <motion.div
                                                        initial={{ width: 0 }}
                                                        animate={{ width: `${device.memory_usage}%` }}
                                                        transition={{ delay: 0.4, duration: 0.8, ease: 'easeOut' }}
                                                        className="bg-gradient-to-r from-purple-500 to-pink-500 h-full rounded-full"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {activeTab === 'interfaces' && (
                            <div>
                                {device.interfaces && device.interfaces.length > 0 ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm">
                                            <thead className="bg-slate-950/50 text-slate-400 text-xs uppercase">
                                                <tr>
                                                    <th className="p-3">Interface</th>
                                                    <th className="p-3">Status</th>
                                                    <th className="p-3">MAC</th>
                                                    <th className="p-3">Speed</th>
                                                    <th className="p-3 text-right">In/Out (Octets)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-800/50">
                                                {device.interfaces.map((iface, i) => (
                                                    <tr key={i} className="hover:bg-slate-800/30 transition-colors">
                                                        <td className="p-3 font-medium text-slate-200 flex items-center gap-2">
                                                            <Network size={14} className="text-slate-500" /> {iface.name}
                                                        </td>
                                                        <td className="p-3">
                                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                                                iface.oper_status === 'up'
                                                                    ? 'bg-emerald-900/30 text-emerald-400 border border-emerald-500/20'
                                                                    : 'bg-red-900/30 text-red-400 border border-red-500/20'
                                                            }`}>
                                                                {iface.oper_status}
                                                            </span>
                                                        </td>
                                                        <td className="p-3 font-mono text-xs text-slate-400">{iface.mac_address || '-'}</td>
                                                        <td className="p-3 text-slate-400">{iface.speed || '-'}</td>
                                                        <td className="p-3 text-right font-mono text-xs text-slate-500">
                                                            In: {iface.in_octets || 0}<br />
                                                            Out: {iface.out_octets || 0}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <EmptyState
                                        icon={Network}
                                        title="Interface Bilgisi Bulunamadı"
                                        description="SNMP bağlantısı sağlanamamış olabilir. SNMP ayarlarını kontrol edip tekrar deneyin."
                                    />
                                )}
                            </div>
                        )}

                        {activeTab === 'monitors' && (
                            <EmptyState
                                icon={Clock}
                                title="Aktif Monitör Yok"
                                description="Bu cihaza henüz bir monitör tanımlanmamış. HTTP, TCP veya ping monitörü ekleyerek cihazı sürekli izleyebilirsiniz."
                                action={{ label: '+ Monitör Ekle', onClick: () => {} }}
                            />
                        )}
                    </div>
                </motion.div>
            </div>
        </div>
    );
};

export default DeviceDetail;
