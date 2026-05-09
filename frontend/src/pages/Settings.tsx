import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Trash2, Key, Shield, Lock, Bell, ShieldAlert } from 'lucide-react';
import { motion } from 'framer-motion';
import { API_ENDPOINTS } from '../config';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import NotificationSettings from '../components/NotificationSettings';
import Breadcrumb from '../components/ui/Breadcrumb';
import EmptyState from '../components/ui/EmptyState';

interface SnmpCredential {
    id: number;
    name: string;
    version: number;
    community?: string;
    username?: string;
    auth_key?: string;
    priv_key?: string;
    target_ip?: string;
}

interface SnmpFormData {
    name: string;
    version: number;
    community: string;
    username: string;
    auth_key: string;
    priv_key: string;
    target_ip: string;
}

const Settings: React.FC = () => {
    const { user } = useAuth();
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<'snmp' | 'notifications'>('snmp');

    // SNMP State
    const [credentials, setCredentials] = useState<SnmpCredential[]>([]);
    const [showModal, setShowModal] = useState<boolean>(false);
    
    // SNMP Form State
    const [formData, setFormData] = useState<SnmpFormData>({
        name: "",
        version: 2,
        community: "public",
        username: "",
        auth_key: "",
        priv_key: "",
        target_ip: ""
    });

    const fetchCredentials = async () => {
        try {
            const res = await axios.get<SnmpCredential[]>(API_ENDPOINTS.SETTINGS);
            setCredentials(res.data);
        } catch (e) {
            console.error(e);
        }
    };

    useEffect(() => {
        if (user?.role === 'admin' && activeTab === 'snmp') {
            fetchCredentials();
        }
    }, [user, activeTab]);

    const handleDelete = async (id: number) => {
        if(!window.confirm("Silmek istediğinize emin misiniz?")) return;
        try {
            await axios.delete(`${API_ENDPOINTS.SETTINGS}${id}`);
            setCredentials(prev => prev.filter(c => c.id !== id));
            toast.info("Profil silindi.");
        } catch (e) {
            toast.error("Silme hatası!");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await axios.post<SnmpCredential>(API_ENDPOINTS.SETTINGS, formData);
            setCredentials([...credentials, res.data]);
            setShowModal(false);
            setFormData({ name: "", version: 2, community: "public", username: "", auth_key: "", priv_key: "", target_ip: "" });
            toast.success("Profil eklendi.");
        } catch (e: any) {
            toast.error("Ekleme hatası: " + (e.response?.data?.detail || e.message));
        }
    };

    if (user?.role !== 'admin') {
        return (
            <div className="p-8">
                <EmptyState
                    icon={ShieldAlert}
                    title="Erişim Engellendi"
                    description="Bu sayfaya erişim yetkiniz bulunmamaktadır. Yöneticinize başvurun."
                />
            </div>
        );
    }

    return (
        <div className="p-8">
            <Breadcrumb items={[{ label: 'Sistem Ayarları' }]} />
            <h2 className="text-3xl font-bold text-white mb-8">Ayarlar</h2>

            {/* Tabs */}
            <div className="flex gap-1 mb-8 border-b border-slate-700/50">
                {[
                    { key: 'snmp' as const, icon: <Key size={16} />, label: 'SNMP Profilleri' },
                    { key: 'notifications' as const, icon: <Bell size={16} />, label: 'Bildirimler' },
                ].map(tab => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={`relative pb-3 px-4 flex items-center gap-2 font-medium transition-colors duration-200 ${
                            activeTab === tab.key
                                ? 'text-cyan-400'
                                : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        {tab.icon} {tab.label}
                        {activeTab === tab.key && (
                            <motion.div
                                layoutId="activeSettingsTab"
                                className="absolute bottom-0 left-0 right-0 h-0.5 bg-cyan-400"
                            />
                        )}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            {activeTab === 'snmp' ? (
                <>
                    <div className="flex justify-end mb-6">
                        <button 
                            onClick={() => setShowModal(true)}
                            className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl flex items-center gap-2 font-semibold text-sm transition-all duration-200 shadow-lg shadow-cyan-500/20 active:scale-95"
                        >
                            <Plus size={16} /> Yeni Profil Ekle
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {credentials.map(cred => (
                            <div key={cred.id} className="bg-slate-800 p-6 rounded-xl border border-slate-700 relative group">
                                <button 
                                    onClick={() => handleDelete(cred.id)}
                                    className="absolute top-4 right-4 text-slate-600 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                                >
                                    <Trash2 size={18} />
                                </button>

                                    <div className="flex items-center gap-3 mb-4">
                                        <div className={`p-3 rounded-lg ${cred.version === 3 ? 'bg-purple-500/20 text-purple-400' : 'bg-blue-500/20 text-blue-400'}`}>
                                            <Key size={24} />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-white">{cred.name}</h3>
                                            <div className="flex gap-2 mt-1">
                                                <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                                                    SNMP v{cred.version === 1 ? '2c' : cred.version}
                                                </span>
                                                {cred.target_ip && (
                                                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                                                        {cred.target_ip}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                <div className="space-y-2 text-sm text-slate-400">
                                    {cred.version === 3 ? (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <Shield size={14} /> User: <span className="text-white">{cred.username}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Lock size={14} /> Auth: SHA / Priv: AES
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <Shield size={14} /> Community: <span className="text-white">{cred.community}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* SNMP Modal */}
                    {showModal && (
                        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                            <div className="bg-slate-900 p-8 rounded-xl border border-slate-700 w-full max-w-md">
                                <h3 className="text-xl font-bold text-white mb-6">Yeni SNMP Profili</h3>
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Profil Adı</label>
                                        <input 
                                            required
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                            value={formData.name}
                                            onChange={e => setFormData({...formData, name: e.target.value})}
                                            placeholder="Örn: Ofis Switchleri"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Hedef IP (Opsiyonel)</label>
                                        <input 
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white font-mono"
                                            value={formData.target_ip}
                                            onChange={e => setFormData({...formData, target_ip: e.target.value})}
                                            placeholder="Örn: 192.168.1.10 (Boş ise tüm cihazlar için denenir)"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">SNMP Versiyonu</label>
                                        <select 
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                            value={formData.version}
                                            onChange={e => setFormData({...formData, version: parseInt(e.target.value)})}
                                        >
                                            <option value={2}>v2c (Community String)</option>
                                            <option value={3}>v3 (User Security Model)</option>
                                        </select>
                                    </div>

                                    {formData.version === 2 ? (
                                        <div>
                                            <label className="block text-xs text-slate-400 mb-1">Community String</label>
                                            <input 
                                                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                                value={formData.community}
                                                onChange={e => setFormData({...formData, community: e.target.value})}
                                            />
                                        </div>
                                    ) : (
                                        <>
                                            <div>
                                                <label className="block text-xs text-slate-400 mb-1">Kullanıcı Adı (Username)</label>
                                                <input 
                                                    required
                                                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                                    value={formData.username}
                                                    onChange={e => setFormData({...formData, username: e.target.value})}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs text-slate-400 mb-1">Auth Password (SHA)</label>
                                                <input 
                                                    type="password"
                                                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                                    value={formData.auth_key}
                                                    onChange={e => setFormData({...formData, auth_key: e.target.value})}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs text-slate-400 mb-1">Privacy Password (AES)</label>
                                                <input 
                                                    type="password"
                                                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white"
                                                    value={formData.priv_key}
                                                    onChange={e => setFormData({...formData, priv_key: e.target.value})}
                                                />
                                            </div>
                                        </>
                                    )}

                                    <div className="flex justify-end gap-3 mt-6">
                                        <button 
                                            type="button"
                                            onClick={() => setShowModal(false)}
                                            className="px-4 py-2 text-slate-400 hover:text-white"
                                        >
                                            İptal
                                        </button>
                                        <button 
                                            type="submit"
                                            className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-bold"
                                        >
                                            Kaydet
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}
                </>
            ) : (
                <NotificationSettings />
            )}
        </div>
    );
};

export default Settings;

