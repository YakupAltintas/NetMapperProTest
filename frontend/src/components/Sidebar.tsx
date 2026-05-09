import React, { useState } from 'react';
import { LayoutDashboard, Network, List, Settings, Activity, LogOut, User as UserIcon, Building2, ChevronDown, ChevronRight, FileText, FlaskConical, MapPin, Layers } from 'lucide-react';
import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Site } from '../types';

interface NavItem {
    icon: React.ReactNode;
    label: string;
    path: string;
}

const SiteTreeItem: React.FC<{ site: Site; level: number; activeSiteId: number | null; onSelect: (id: number | null) => void }> = ({ site, level, activeSiteId, onSelect }) => {
    const [expanded, setExpanded] = useState(false);
    const hasChildren = site.children && site.children.length > 0;
    const isActive = activeSiteId === site.id;

    const typeIcons: Record<string, string> = {
        campus: '🏫',
        building: '🏢',
        branch: '🏬',
        datacenter: '🖥️',
        department: '📂',
        floor: '📐',
    };

    return (
        <div>
            <button
                onClick={() => {
                    onSelect(isActive ? null : site.id);
                    if (hasChildren) setExpanded(!expanded);
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-all ${
                    isActive
                        ? 'bg-cyan-500/15 text-cyan-300 font-medium'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
                style={{ paddingLeft: `${8 + level * 16}px` }}
            >
                {hasChildren ? (
                    expanded ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />
                ) : (
                    <span className="w-3 shrink-0" />
                )}
                <span className="shrink-0">{typeIcons[site.site_type] || '📍'}</span>
                <span className="truncate">{site.name}</span>
                {isActive && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />}
            </button>
            {expanded && hasChildren && (
                <div>
                    {site.children!.map(child => (
                        <SiteTreeItem key={child.id} site={child} level={level + 1} activeSiteId={activeSiteId} onSelect={onSelect} />
                    ))}
                </div>
            )}
        </div>
    );
};

const Sidebar: React.FC = () => {
  const { user, logout, activeOrgId, switchOrganization, organizations, sites, activeSiteId, switchSite } = useAuth();

  const navItems: NavItem[] = [
    { icon: <LayoutDashboard size={20} />, label: "Dashboard", path: "/" },
    { icon: <Network size={20} />, label: "Topoloji", path: "/topology" },
    { icon: <List size={20} />, label: "Cihaz Listesi", path: "/devices" },
    { icon: <FileText size={20} />, label: "Loglar", path: "/logs" },
    { icon: <Activity size={20} />, label: "Canlı İzleme", path: "/monitor" },
    { icon: <FlaskConical size={20} />, label: "Simülasyon", path: "/simulation" },
  ];

  if (user?.is_superuser) {
    navItems.push({ icon: <Building2 size={20} />, label: "Kurumlar", path: "/admin/organizations" });
  }

  if (user?.role === 'admin') {
    navItems.push({ icon: <Settings size={20} />, label: "Sistem Ayarları", path: "/settings" });
  }

  return (
    <div className="h-screen w-72 bg-slate-950 border-r border-slate-800 flex flex-col shadow-2xl relative z-50">
      {/* Logo */}
      <div className="p-6 relative overflow-hidden group">
        <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        <div className="relative z-10">
          <h1 className="text-3xl font-black tracking-tight text-white flex items-center gap-2 drop-shadow-[0_0_15px_rgba(6,182,212,0.5)]">
            NetMapper
            <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
          </h1>
          <p className="text-xs text-cyan-400/80 font-mono mt-1 tracking-widest uppercase pl-1">
            Enterprise Edition v3.6
          </p>
        </div>
      </div>
      
      {/* Organization & Site Switcher */}
      <div className="px-4 pb-4 space-y-3">
        {user?.is_superuser ? (
          <>
            {/* Organization Selector */}
            <div className="relative group">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5 pl-1 flex items-center gap-1.5">
                <Building2 size={10} />
                Kurum
              </label>
              <div className="relative">
                <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-cyan-500 z-10" />
                <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 z-10 pointer-events-none" />
                <select 
                  value={activeOrgId || ""} 
                  onChange={(e) => switchOrganization(e.target.value ? parseInt(e.target.value) : null)}
                  className="w-full bg-slate-900/50 border border-slate-700/50 text-slate-200 text-xs rounded-lg py-2 pl-9 pr-7 outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 transition-all appearance-none cursor-pointer hover:bg-slate-800/50"
                >
                  <option value="">— Global Görünüm —</option>
                  {organizations
                    .filter(o => o.is_active)
                    .map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                </select>
              </div>
            </div>

            {/* Site Tree */}
            {activeOrgId && sites.length > 0 && (
              <div>
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5 pl-1 flex items-center gap-1.5">
                  <MapPin size={10} />
                  Alanlar
                </label>
                <div className="bg-slate-900/30 border border-slate-800/50 rounded-lg p-1.5 max-h-40 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                  <button
                    onClick={() => switchSite(null)}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-all mb-0.5 ${
                      !activeSiteId 
                        ? 'bg-cyan-500/15 text-cyan-300 font-medium' 
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    <Layers size={12} />
                    <span>Tüm Alanlar</span>
                    {!activeSiteId && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                  </button>
                  {sites.map(site => (
                    <SiteTreeItem key={site.id} site={site} level={0} activeSiteId={activeSiteId} onSelect={switchSite} />
                  ))}
                </div>
              </div>
            )}

            {/* Warning */}
            {!activeOrgId && (
              <div className="px-3 py-2 bg-amber-500/10 border border-amber-500/20 rounded-lg text-[10px] text-amber-400 flex items-start gap-2">
                <span className="text-sm mt-0.5">⚠</span>
                <span className="leading-tight">İşlem yapmak için lütfen bir kurum seçiniz.</span>
              </div>
            )}
          </>
        ) : user?.organization_id && (
          <div className="p-3 bg-slate-900/50 border border-slate-800/50 rounded-xl backdrop-blur-sm">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Aktif Kurum
            </label>
            <div className="flex items-center gap-2 text-slate-200">
              <Building2 size={16} className="text-cyan-500" />
              <span className="text-sm font-semibold truncate">
                {organizations.find(o => o.id === user.organization_id)?.name || `Kurum #${user.organization_id}`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent py-2">
        <div className="px-3 pb-2">
          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Menü</span>
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `relative group flex items-center gap-3 px-3 py-3 rounded-lg transition-all duration-200 ${
                isActive 
                  ? "bg-gradient-to-r from-cyan-500/10 to-transparent text-cyan-400 font-medium" 
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-cyan-500 rounded-r-full shadow-[0_0_10px_rgba(6,182,212,0.6)]" />
                )}
                
                <span className={`transition-transform duration-200 ${isActive ? 'scale-110' : 'group-hover:scale-110'}`}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
                
                <div className="absolute inset-0 rounded-lg bg-gradient-to-r from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User Profile */}
      <div className="p-4 mt-auto bg-gradient-to-t from-slate-900 to-slate-900/50 border-t border-slate-800">
        {user && (
           <Link to="/profile" className="group flex items-center gap-3 p-3 rounded-xl bg-slate-800/30 border border-slate-700/50 hover:border-slate-600 transition-all mb-3 backdrop-blur-sm hover:shadow-lg hover:shadow-cyan-900/10">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 p-[1px] shadow-lg group-hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-lg bg-slate-900 flex items-center justify-center">
                  <UserIcon size={20} className="text-cyan-400" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-200 truncate group-hover:text-white transition-colors">
                    {user.username}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wide group-hover:text-cyan-400 transition-colors">Profilim</span>
                    {user.is_superuser && (
                      <span className="text-[9px] bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded-sm border border-cyan-500/30 shadow-[0_0_10px_rgba(6,182,212,0.2)]">
                        SUPER
                      </span>
                    )}
                  </div>
              </div>
           </Link>
        )}
        
        <button 
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-red-400 hover:text-white hover:bg-red-600/90 border border-transparent hover:border-red-500/50 rounded-xl transition-all duration-200 group shadow-lg hover:shadow-red-900/20 active:scale-95"
        >
          <LogOut size={18} className="group-hover:-translate-x-1 transition-transform duration-200" />
          <span className="font-medium text-sm">Oturumu Kapat</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
