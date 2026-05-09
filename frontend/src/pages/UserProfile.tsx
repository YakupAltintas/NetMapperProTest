import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Shield, Key, Clock, Save, Activity } from 'lucide-react';
import { motion } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import Breadcrumb from '../components/ui/Breadcrumb';

const UserProfile: React.FC = () => {
    const { user } = useAuth();
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<'details' | 'security' | 'activity'>('details');
    
    // Security Form
    const [passwords, setPasswords] = useState({
        current: "",
        new: "",
        confirm: ""
    });

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (passwords.new !== passwords.confirm) {
            toast.error("Yeni şifreler eşleşmiyor!");
            return;
        }
        
        try {
            // Backend endpoint needs to be implemented for password change
            // await axios.post(`${API_ENDPOINTS.AUTH}/change-password`, { ... });
            toast.info("Şifre değiştirme özelliği yakında eklenecek.");
            setPasswords({ current: "", new: "", confirm: "" });
        } catch (e: any) {
            toast.error("Hata: " + (e.response?.data?.detail || e.message));
        }
    };

    if (!user) return <div className="p-8 text-slate-400">Kullanıcı bulunamadı.</div>;

    return (
        <div className="p-8 max-w-6xl mx-auto">
            <Breadcrumb items={[{ label: 'Kullanıcı Profili' }]} />
            <h2 className="text-3xl font-bold text-white mb-2">Kullanıcı Profili</h2>
            <p className="text-slate-400 mb-8">Hesap bilgilerinizi ve güvenlik ayarlarınızı yönetin.</p>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                {/* Left Sidebar */}
                <div className="lg:col-span-1 space-y-2">
                    {([
                        { key: 'details' as const, icon: <User size={16} />, label: 'Hesap Detayları' },
                        { key: 'security' as const, icon: <Key size={16} />, label: 'Güvenlik' },
                        { key: 'activity' as const, icon: <Activity size={16} />, label: 'Son Hareketler' },
                    ]).map(tab => (
                        <button
                            key={tab.key}
                            onClick={() => setActiveTab(tab.key)}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                                activeTab === tab.key
                                    ? 'bg-gradient-to-r from-cyan-600/15 to-blue-600/15 text-cyan-400 border border-cyan-500/25 shadow-lg shadow-cyan-900/10'
                                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent'
                            }`}
                        >
                            {tab.icon}
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <div className="lg:col-span-3">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 min-h-[400px]">
                        
                        {activeTab === 'details' && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="space-y-6"
                            >
                                <div className="flex items-center gap-6 pb-6 border-b border-slate-800/50">
                                    <div className="relative group">
                                        <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-4xl font-bold text-white shadow-xl group-hover:shadow-cyan-500/20 transition-shadow duration-300">
                                            {user.username.substring(0, 2).toUpperCase()}
                                        </div>
                                        <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-slate-900" />
                                    </div>
                                    <div>
                                        <h3 className="text-2xl font-bold text-white">{user.username}</h3>
                                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-500/20 text-blue-400 text-xs font-medium border border-blue-500/30 mt-2">
                                            <Shield size={12} />
                                            {user.role.toUpperCase()}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div className="space-y-1">
                                        <label className="text-xs text-slate-500 uppercase font-semibold">Kullanıcı Adı</label>
                                        <div className="bg-slate-800/50 border border-slate-700 rounded p-3 text-slate-300">
                                            {user.username}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs text-slate-500 uppercase font-semibold">E-Posta</label>
                                        <div className="bg-slate-800/50 border border-slate-700 rounded p-3 text-slate-300">
                                            {user.email || 'Belirtilmemiş'}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs text-slate-500 uppercase font-semibold">Rol / Yetki</label>
                                        <div className="bg-slate-800/50 border border-slate-700 rounded p-3 text-slate-300">
                                            {user.is_superuser ? 'Super Admin' : user.role}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs text-slate-500 uppercase font-semibold">Son Giriş</label>
                                        <div className="bg-slate-800/50 border border-slate-700 rounded p-3 text-slate-300 flex items-center gap-2">
                                            <Clock size={16} className="text-slate-500" />
                                            {/* Last login bilgisi token'da yoksa şimdilik placeholder */}
                                            Bugün
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        )}

                        {activeTab === 'security' && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="max-w-md"
                            >
                                <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                                    <Key className="text-cyan-400" size={20} />
                                    Şifre Değiştir
                                </h3>
                                
                                <form onSubmit={handlePasswordChange} className="space-y-4">
                                    <div>
                                        <label className="block text-sm text-slate-400 mb-1">Mevcut Şifre</label>
                                        <input 
                                            type="password"
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white focus:border-cyan-500 outline-none transition-colors"
                                            value={passwords.current}
                                            onChange={e => setPasswords({...passwords, current: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm text-slate-400 mb-1">Yeni Şifre</label>
                                        <input 
                                            type="password"
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white focus:border-cyan-500 outline-none transition-colors"
                                            value={passwords.new}
                                            onChange={e => setPasswords({...passwords, new: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm text-slate-400 mb-1">Yeni Şifre (Tekrar)</label>
                                        <input 
                                            type="password"
                                            className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-white focus:border-cyan-500 outline-none transition-colors"
                                            value={passwords.confirm}
                                            onChange={e => setPasswords({...passwords, confirm: e.target.value})}
                                        />
                                    </div>

                                    <div className="pt-4">
                                        <button 
                                            type="submit"
                                            className="flex items-center gap-2 px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-medium transition-all duration-200 shadow-lg shadow-cyan-500/20 active:scale-95"
                                        >
                                            <Save size={16} />
                                            Şifreyi Güncelle
                                        </button>
                                    </div>
                                </form>
                            </motion.div>
                        )}

                        {activeTab === 'activity' && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="flex flex-col items-center justify-center py-16 text-slate-500"
                            >
                                <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700/50 flex items-center justify-center mb-4">
                                    <Activity size={28} className="text-slate-500" />
                                </div>
                                <p className="font-medium text-slate-400">Henüz görüntülenecek aktivite kaydı yok.</p>
                                <p className="text-sm mt-1.5 text-slate-500">Sistem logları ve kullanıcı hareketleri burada listelenecek.</p>
                            </motion.div>
                        )}

                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserProfile;

