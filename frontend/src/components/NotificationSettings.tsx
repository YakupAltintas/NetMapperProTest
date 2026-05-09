import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_ENDPOINTS } from '../config';
import { Save, RefreshCw, Bell, Mail, Webhook, CheckCircle2, XCircle, Trash2 } from 'lucide-react';

interface NotificationSetting {
    id?: number;
    organization_id?: number;
    name: string;
    type: 'email' | 'webhook';
    email_to: string;
    webhook_url: string;
    trigger_device_down: boolean;
    trigger_device_up: boolean;
    trigger_high_latency: boolean;
    trigger_discovery_finished: boolean;
    is_active: boolean;
}

interface NotificationLog {
    id: number;
    title: string;
    status: string;
    created_at: string;
    recipient: string;
}

const NotificationSettings: React.FC = () => {
    const { activeOrgId } = useAuth();
    const toast = useToast();
    
    const [settings, setSettings] = useState<NotificationSetting[]>([]);
    const [logs, setLogs] = useState<NotificationLog[]>([]); // Notification logs

    // New Setting Form
    const [newSetting, setNewSetting] = useState<NotificationSetting>({
        name: "Varsayılan Bildirim",
        type: 'email',
        email_to: "",
        webhook_url: "",
        trigger_device_down: true,
        trigger_device_up: false,
        trigger_high_latency: false,
        trigger_discovery_finished: true,
        is_active: true
    });

    const fetchSettings = async () => {
        try {
            const res = await axios.get<NotificationSetting[]>(API_ENDPOINTS.NOTIFICATIONS);
            setSettings(res.data);
            
            const logsRes = await axios.get(`${API_ENDPOINTS.NOTIFICATIONS}logs`);
            setLogs(logsRes.data);
        } catch (e) {
            console.error(e);
            toast.error("Ayarlar yüklenemedi.");
        }
    };

    useEffect(() => {
        if (activeOrgId) {
            fetchSettings();
        }
    }, [activeOrgId]);

    const handleSave = async () => {
        if (!newSetting.name) return toast.error("Kural adı zorunludur.");
        if (newSetting.type === 'email' && !newSetting.email_to) return toast.error("Email adresi zorunludur.");
        if (newSetting.type === 'webhook' && !newSetting.webhook_url) return toast.error("Webhook URL zorunludur.");

        try {
            await axios.post(API_ENDPOINTS.NOTIFICATIONS, newSetting);
            toast.success("Bildirim kuralı kaydedildi.");
            fetchSettings();
            // Reset form
            setNewSetting({
                ...newSetting,
                name: "",
                email_to: "",
                webhook_url: ""
            });
        } catch (e: any) {
            toast.error("Kaydetme başarısız: " + (e.response?.data?.detail || e.message));
        }
    };

    const handleDelete = async (id: number) => {
        if (!window.confirm("Bu kuralı silmek istediğinize emin misiniz?")) return;
        try {
            await axios.delete(`${API_ENDPOINTS.NOTIFICATIONS}${id}`);
            setSettings(prev => prev.filter(s => s.id !== id));
            toast.info("Kural silindi.");
        } catch (e) {
            toast.error("Silme hatası.");
        }
    };

    const handleTest = async (id: number) => {
        try {
            await axios.post(`${API_ENDPOINTS.NOTIFICATIONS}${id}/test`);
            toast.success("Test bildirimi gönderildi.");
        } catch (e: any) {
            toast.error("Test başarısız: " + e.message);
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex justify-between items-center">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                    <Bell className="text-yellow-400" /> Bildirim Kuralları
                </h3>
                <button onClick={fetchSettings} className="p-2 bg-slate-800 rounded hover:bg-slate-700 text-slate-300">
                    <RefreshCw size={18} />
                </button>
            </div>

            {/* Create New Rule */}
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-6">
                <h4 className="font-bold text-slate-300 mb-4 text-sm uppercase tracking-wide">Yeni Kural Oluştur</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs text-slate-500 block mb-1">Kural Adı</label>
                            <input 
                                className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white text-sm"
                                value={newSetting.name}
                                onChange={e => setNewSetting({...newSetting, name: e.target.value})}
                                placeholder="Örn: Kritik Sunucu Alarmı"
                            />
                        </div>
                        <div>
                            <label className="text-xs text-slate-500 block mb-1">Bildirim Tipi</label>
                            <div className="flex gap-4">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="type" 
                                        checked={newSetting.type === 'email'} 
                                        onChange={() => setNewSetting({...newSetting, type: 'email'})}
                                        className="accent-cyan-500"
                                    />
                                    <span className="text-sm text-slate-300 flex items-center gap-1"><Mail size={14}/> Email</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="type" 
                                        checked={newSetting.type === 'webhook'} 
                                        onChange={() => setNewSetting({...newSetting, type: 'webhook'})}
                                        className="accent-cyan-500"
                                    />
                                    <span className="text-sm text-slate-300 flex items-center gap-1"><Webhook size={14}/> Webhook</span>
                                </label>
                            </div>
                        </div>
                        {newSetting.type === 'email' ? (
                            <div>
                                <label className="text-xs text-slate-500 block mb-1">Alıcı Email Adresleri (Virgülle ayırın)</label>
                                <input 
                                    className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white text-sm"
                                    value={newSetting.email_to}
                                    onChange={e => setNewSetting({...newSetting, email_to: e.target.value})}
                                    placeholder="admin@sirket.com, it@sirket.com"
                                />
                            </div>
                        ) : (
                            <div>
                                <label className="text-xs text-slate-500 block mb-1">Webhook URL (Slack/Teams/Discord)</label>
                                <input 
                                    className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white text-sm"
                                    value={newSetting.webhook_url}
                                    onChange={e => setNewSetting({...newSetting, webhook_url: e.target.value})}
                                    placeholder="https://hooks.slack.com/services/..."
                                />
                            </div>
                        )}
                    </div>

                    <div className="space-y-4">
                        <label className="text-xs text-slate-500 block mb-1">Tetikleyiciler (Triggers)</label>
                        <div className="space-y-2 bg-slate-950/50 p-4 rounded-lg border border-slate-800">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={newSetting.trigger_device_down} onChange={e => setNewSetting({...newSetting, trigger_device_down: e.target.checked})} className="accent-red-500" />
                                <span className="text-sm text-slate-300">Cihaz Erişilemez Olduğunda (Device Down)</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={newSetting.trigger_device_up} onChange={e => setNewSetting({...newSetting, trigger_device_up: e.target.checked})} className="accent-green-500" />
                                <span className="text-sm text-slate-300">Cihaz Tekrar Geldiğinde (Device Up)</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={newSetting.trigger_high_latency} onChange={e => setNewSetting({...newSetting, trigger_high_latency: e.target.checked})} className="accent-yellow-500" />
                                <span className="text-sm text-slate-300">Yüksek Gecikme (High Latency)</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={newSetting.trigger_discovery_finished} onChange={e => setNewSetting({...newSetting, trigger_discovery_finished: e.target.checked})} className="accent-blue-500" />
                                <span className="text-sm text-slate-300">Tarama Tamamlandığında</span>
                            </label>
                        </div>
                        <div className="flex justify-end pt-2">
                            <button onClick={handleSave} className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-lg flex items-center gap-2 font-bold text-sm shadow-lg">
                                <Save size={16} /> Kuralı Kaydet
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Existing Rules */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {settings.map(setting => (
                    <div key={setting.id} className="bg-slate-800 border border-slate-700 rounded-xl p-5 relative group hover:border-slate-500 transition-colors">
                        <div className="flex justify-between items-start mb-3">
                            <div className="flex items-center gap-2">
                                <div className={`p-2 rounded ${setting.type === 'email' ? 'bg-blue-500/20 text-blue-400' : 'bg-purple-500/20 text-purple-400'}`}>
                                    {setting.type === 'email' ? <Mail size={18} /> : <Webhook size={18} />}
                                </div>
                                <h4 className="font-bold text-white">{setting.name}</h4>
                            </div>
                            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => setting.id && handleTest(setting.id)} className="text-xs bg-slate-700 hover:bg-slate-600 px-2 py-1 rounded text-white">Test</button>
                                <button onClick={() => setting.id && handleDelete(setting.id)} className="text-red-400 hover:text-red-300"><Trash2 size={18}/></button>
                            </div>
                        </div>
                        <div className="text-xs text-slate-400 mb-3 truncate font-mono">
                            {setting.type === 'email' ? setting.email_to : setting.webhook_url}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {setting.trigger_device_down && <span className="text-[10px] bg-red-900/30 text-red-400 px-2 py-0.5 rounded border border-red-900/50">Down</span>}
                            {setting.trigger_device_up && <span className="text-[10px] bg-green-900/30 text-green-400 px-2 py-0.5 rounded border border-green-900/50">Up</span>}
                            {setting.trigger_discovery_finished && <span className="text-[10px] bg-blue-900/30 text-blue-400 px-2 py-0.5 rounded border border-blue-900/50">Discovery</span>}
                        </div>
                    </div>
                ))}
            </div>

            {/* Logs Preview */}
            {logs.length > 0 && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
                    <h4 className="font-bold text-slate-300 mb-4 text-sm uppercase tracking-wide">Son Bildirim Kayıtları</h4>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                        {logs.map((log) => (
                            <div key={log.id} className="flex items-center justify-between bg-slate-950/50 p-3 rounded border border-slate-800 text-sm">
                                <div className="flex items-center gap-3">
                                    {log.status === 'success' ? <CheckCircle2 size={16} className="text-green-500" /> : <XCircle size={16} className="text-red-500" />}
                                    <span className="text-slate-300 font-medium">{log.title}</span>
                                    <span className="text-slate-500 text-xs">({new Date(log.created_at).toLocaleString()})</span>
                                </div>
                                <span className="text-xs text-slate-500 truncate max-w-[200px]">{log.recipient}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotificationSettings;

