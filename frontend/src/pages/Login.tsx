import React, { useState } from 'react';
import { AxiosError } from 'axios';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Lock, User, Eye, EyeOff, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import NetworkBackground from '../components/NetworkBackground';

function fastApiDetail(err: unknown): string | undefined {
    const data = (err as AxiosError<{ detail?: unknown }>).response?.data;
    const d = data?.detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d))
        return d
            .map((item: { msg?: string }) => item?.msg)
            .filter(Boolean)
            .join('; ');
    return undefined;
}

const Login: React.FC = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            await login(username.trim(), password);
            navigate('/');
        } catch (err: unknown) {
            const ax = err as AxiosError<{ detail?: unknown }>;
            const status = ax.response?.status;
            const detail = fastApiDetail(err);

            if (status === 403) {
                setError('Erişim engellendi: ' + (detail ?? ''));
            } else if (status === 429) {
                setError('Çok fazla giriş denemesi yapıldı. Bir dakika sonra tekrar deneyin.');
            } else if (status === 400 && detail) {
                setError(
                    detail === 'Inactive user'
                        ? 'Hesabınız pasif. Yönetici ile iletişime geçin.'
                        : detail,
                );
            } else if (status === 401) {
                setError(
                    detail === 'Incorrect username or password'
                        ? 'Kullanıcı adı veya şifre hatalı.'
                        : detail ?? 'Kullanıcı adı veya şifre hatalı.',
                );
            } else if (!ax.response) {
                setError(
                    'Sunucuya ulaşılamıyor. Backend çalışıyor mu ve VITE_API_URL doğru mu kontrol edin.',
                );
            } else {
                setError(detail ?? 'Giriş tamamlanamadı. Kullanıcı adı veya şifre hatalı olabilir.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden">
            <NetworkBackground />

            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(6,182,212,0.08)_0%,transparent_70%)]" />
            <div className="absolute inset-0 bg-[linear-gradient(rgba(6,182,212,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(6,182,212,0.02)_1px,transparent_1px)] bg-[size:64px_64px]" />

            <motion.div
                initial={{ opacity: 0, y: 30, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 w-full max-w-md mx-4"
            >
                <div className="backdrop-blur-xl bg-slate-900/60 p-8 rounded-2xl border border-slate-700/50 shadow-[0_0_80px_rgba(6,182,212,0.1),0_25px_50px_rgba(0,0,0,0.5)]">
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15, duration: 0.4 }}
                        className="text-center mb-8"
                    >
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 mb-4 shadow-[0_0_30px_rgba(6,182,212,0.2)]">
                            <div className="w-3 h-3 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_12px_rgba(6,182,212,0.8)]" />
                        </div>
                        <h1 className="text-3xl font-black tracking-tight text-white drop-shadow-[0_0_20px_rgba(6,182,212,0.3)]">
                            NetMapper
                            <span className="text-cyan-400"> Pro</span>
                        </h1>
                        <p className="text-slate-400 text-sm mt-1.5 tracking-wide">
                            Kurumsal Ağ Yönetim Platformu
                        </p>
                    </motion.div>

                    {error && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="bg-red-500/10 border border-red-500/30 text-red-400 p-3.5 rounded-xl mb-6 text-sm text-center backdrop-blur-sm"
                        >
                            {error}
                        </motion.div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.25, duration: 0.4 }}
                        >
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Kullanıcı Adı
                            </label>
                            <div className="relative group">
                                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-cyan-400 transition-colors duration-200" size={18} />
                                <input
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    className="w-full bg-slate-800/50 border border-slate-700/50 rounded-xl py-3 pl-11 pr-4 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 focus:bg-slate-800/80 transition-all duration-200"
                                    placeholder="admin"
                                    required
                                    autoComplete="username"
                                    disabled={isLoading}
                                />
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.35, duration: 0.4 }}
                        >
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Şifre
                            </label>
                            <div className="relative group">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-cyan-400 transition-colors duration-200" size={18} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-slate-800/50 border border-slate-700/50 rounded-xl py-3 pl-11 pr-12 text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 focus:bg-slate-800/80 transition-all duration-200"
                                    placeholder="••••••••"
                                    required
                                    autoComplete="current-password"
                                    disabled={isLoading}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.45, duration: 0.4 }}
                        >
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="relative w-full overflow-hidden bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:from-cyan-800 disabled:to-blue-800 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl transition-all duration-300 shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/40 active:scale-[0.98] group"
                            >
                                <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
                                <span className="relative flex items-center justify-center gap-2">
                                    {isLoading ? (
                                        <>
                                            <Loader2 size={18} className="animate-spin" />
                                            Giriş yapılıyor...
                                        </>
                                    ) : (
                                        'Giriş Yap'
                                    )}
                                </span>
                            </button>
                        </motion.div>
                    </form>

                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.6, duration: 0.5 }}
                        className="mt-8 text-center text-xs text-slate-600"
                    >
                        &copy; {new Date().getFullYear()} NetMapper Pro Enterprise
                    </motion.div>
                </div>
            </motion.div>
        </div>
    );
};

export default Login;
