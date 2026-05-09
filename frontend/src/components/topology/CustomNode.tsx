import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';

const CustomNode: React.FC<NodeProps> = ({ data, selected }) => {
  const device = data.device;
  const isCore = data.isCore;
  const isOnline = device?.is_online;
  const healthScore = data.healthScore as number | undefined;

  return (
    <div className={`relative group transition-transform duration-200 ${selected ? 'z-10 scale-110' : 'hover:scale-105'}`}>
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2.5 !h-2.5 !bg-cyan-500/60 !border-2 !border-cyan-400/40 !-top-1.5 !rounded-full"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        className="!w-2.5 !h-2.5 !bg-cyan-500/60 !border-2 !border-cyan-400/40 !-left-1.5 !rounded-full"
      />

      {selected && (
        <div className="absolute -inset-3 rounded-2xl bg-cyan-400/15 blur-xl pointer-events-none" />
      )}
      {isCore && (
        <div className="absolute -inset-1 rounded-2xl bg-indigo-500/10 blur-lg pointer-events-none" />
      )}

      <div className={`
        relative px-3 py-3 rounded-2xl border backdrop-blur-sm transition-all duration-300 min-w-[110px]
        ${isCore
          ? 'bg-gradient-to-b from-indigo-950/90 via-slate-900/90 to-slate-950/90 border-indigo-500/40 shadow-lg shadow-indigo-500/10'
          : 'bg-gradient-to-b from-slate-900/90 to-slate-950/90 border-slate-700/60 shadow-lg shadow-black/30'
        }
        ${selected
          ? 'ring-2 ring-cyan-400/70 border-cyan-400/50'
          : 'hover:border-slate-500/70 hover:shadow-xl'
        }
      `}>
        <div className={`
          absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full border-2
          ${isOnline
            ? 'bg-emerald-400 border-emerald-900 shadow-lg shadow-emerald-400/50'
            : 'bg-red-500 border-red-900 shadow-lg shadow-red-500/40'
          }
        `}>
          {isOnline && (
            <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
          )}
        </div>

        <div className={`
          w-11 h-11 mx-auto rounded-xl flex items-center justify-center mb-2 transition-colors
          ${isCore
            ? 'bg-gradient-to-br from-indigo-500/25 to-cyan-500/15 ring-1 ring-indigo-400/20'
            : 'bg-slate-800/70 ring-1 ring-slate-700/40'
          }
        `}>
          {data.iconElement}
        </div>

        <div className="text-center space-y-0.5">
          <div className="text-[10px] font-semibold text-slate-100 truncate max-w-[100px] mx-auto leading-tight">
            {device?.hostname || 'Unknown'}
          </div>
          <div className="text-[8px] text-slate-500 font-mono">
            {device?.ip}
          </div>
        </div>

        {healthScore != null && (
          <div className="mt-2 mx-1">
            <div className="h-1 rounded-full bg-slate-800/80 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  healthScore >= 80 ? 'bg-gradient-to-r from-emerald-500 to-emerald-400' :
                  healthScore >= 50 ? 'bg-gradient-to-r from-yellow-500 to-amber-400' :
                  'bg-gradient-to-r from-red-500 to-red-400'
                }`}
                style={{ width: `${healthScore}%` }}
              />
            </div>
            <div className={`text-[7px] text-center mt-0.5 font-medium ${
              healthScore >= 80 ? 'text-emerald-400/70' :
              healthScore >= 50 ? 'text-yellow-400/70' :
              'text-red-400/70'
            }`}>
              {healthScore}%
            </div>
          </div>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2.5 !h-2.5 !bg-cyan-500/60 !border-2 !border-cyan-400/40 !-bottom-1.5 !rounded-full"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="source-right"
        className="!w-2.5 !h-2.5 !bg-cyan-500/60 !border-2 !border-cyan-400/40 !-right-1.5 !rounded-full"
      />
    </div>
  );
};

export default memo(CustomNode);
