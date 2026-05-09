import React, { createContext, useContext, useState, useCallback, useEffect, useRef, ReactNode } from 'react';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ToastContextType, ToastMessage, ToastAction } from '../types/toast';

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const MAX_VISIBLE_TOASTS = 5;

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [toasts, setToasts] = useState<ToastMessage[]>([]);

    const removeToast = useCallback((id: number) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    const addToast = useCallback((
        message: string,
        type: ToastMessage['type'] = 'info',
        duration: number = 4000,
        action?: ToastAction
    ) => {
        const id = Date.now() + Math.random();
        const createdAt = Date.now();

        setToasts(prev => {
            const next = [...prev, { id, message, type, duration, createdAt, action }];
            if (next.length > MAX_VISIBLE_TOASTS) {
                return next.slice(-MAX_VISIBLE_TOASTS);
            }
            return next;
        });

        setTimeout(() => removeToast(id), duration);
    }, [removeToast]);

    const success = useCallback((msg: string, action?: ToastAction) => addToast(msg, 'success', 4000, action), [addToast]);
    const error = useCallback((msg: string, action?: ToastAction) => addToast(msg, 'error', 6000, action), [addToast]);
    const warning = useCallback((msg: string, action?: ToastAction) => addToast(msg, 'warning', 5000, action), [addToast]);
    const info = useCallback((msg: string, action?: ToastAction) => addToast(msg, 'info', 4000, action), [addToast]);

    return (
        <ToastContext.Provider value={{ addToast, removeToast, success, error, warning, info }}>
            {children}
            <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 pointer-events-none w-[380px]">
                <AnimatePresence mode="popLayout">
                    {toasts.map((toast, index) => (
                        <ToastItem
                            key={toast.id}
                            toast={toast}
                            index={index}
                            onClose={() => removeToast(toast.id)}
                        />
                    ))}
                </AnimatePresence>
            </div>
        </ToastContext.Provider>
    );
};

interface ToastItemProps {
    toast: ToastMessage;
    index: number;
    onClose: () => void;
}

const toastConfig = {
    success: {
        icon: <CheckCircle size={18} />,
        border: 'border-emerald-500/40',
        text: 'text-emerald-400',
        progressColor: 'bg-emerald-500',
        glow: 'shadow-emerald-500/10',
    },
    error: {
        icon: <AlertCircle size={18} />,
        border: 'border-red-500/40',
        text: 'text-red-400',
        progressColor: 'bg-red-500',
        glow: 'shadow-red-500/10',
    },
    warning: {
        icon: <AlertTriangle size={18} />,
        border: 'border-amber-500/40',
        text: 'text-amber-400',
        progressColor: 'bg-amber-500',
        glow: 'shadow-amber-500/10',
    },
    info: {
        icon: <Info size={18} />,
        border: 'border-blue-500/40',
        text: 'text-blue-400',
        progressColor: 'bg-blue-500',
        glow: 'shadow-blue-500/10',
    },
};

const ToastItem: React.FC<ToastItemProps> = ({ toast, onClose }) => {
    const config = toastConfig[toast.type];
    const progressRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = progressRef.current;
        if (!el) return;

        const elapsed = Date.now() - toast.createdAt;
        const remaining = Math.max(toast.duration - elapsed, 0);
        const startPercent = (remaining / toast.duration) * 100;

        el.style.width = `${startPercent}%`;
        el.offsetHeight; // force reflow

        el.style.transition = `width ${remaining}ms linear`;
        el.style.width = '0%';
    }, [toast.createdAt, toast.duration]);

    return (
        <motion.div
            layout
            initial={{ opacity: 0, x: 60, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, scale: 0.9 }}
            transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
            className={`
                pointer-events-auto
                relative overflow-hidden
                flex flex-col
                rounded-xl border ${config.border}
                bg-slate-900/95 backdrop-blur-xl
                shadow-xl ${config.glow}
            `}
        >
            <div className="flex items-start gap-3 px-4 py-3.5">
                <div className={`${config.text} flex-shrink-0 mt-0.5`}>
                    {config.icon}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-200 leading-snug">
                        {toast.message}
                    </p>
                    {toast.action && (
                        <button
                            onClick={() => {
                                toast.action!.onClick();
                                onClose();
                            }}
                            className={`mt-1.5 text-xs font-semibold ${config.text} hover:underline`}
                        >
                            {toast.action.label}
                        </button>
                    )}
                </div>
                <button
                    onClick={onClose}
                    className="text-slate-500 hover:text-white transition-colors flex-shrink-0"
                >
                    <X size={14} />
                </button>
            </div>

            <div className="h-[2px] w-full bg-slate-800/50">
                <div
                    ref={progressRef}
                    className={`h-full ${config.progressColor} opacity-60`}
                />
            </div>
        </motion.div>
    );
};

export const useToast = (): ToastContextType => {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used within a ToastProvider');
    }
    return context;
};
