import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';

interface Props {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<Props> = ({
  title, message, confirmLabel = 'Onayla', cancelLabel = 'İptal',
  variant = 'danger', onConfirm, onCancel,
}) => {
  const colors = {
    danger: { bg: 'from-red-600 to-red-700', icon: 'text-red-400', border: 'border-red-500/20' },
    warning: { bg: 'from-amber-600 to-amber-700', icon: 'text-amber-400', border: 'border-amber-500/20' },
    info: { bg: 'from-cyan-600 to-blue-600', icon: 'text-cyan-400', border: 'border-cyan-500/20' },
  }[variant];

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onCancel}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className={`bg-slate-950 border ${colors.border} rounded-2xl shadow-2xl w-[400px] p-6 space-y-4`}
      >
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-xl bg-slate-800/80`}>
            <AlertTriangle size={20} className={colors.icon} />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">{title}</h3>
            <p className="text-sm text-slate-400 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onCancel}
            className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
            {cancelLabel}
          </button>
          <button onClick={onConfirm}
            className={`px-5 py-2 bg-gradient-to-r ${colors.bg} text-white text-sm font-semibold rounded-xl shadow-lg transition-all active:scale-95`}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ConfirmDialog;
