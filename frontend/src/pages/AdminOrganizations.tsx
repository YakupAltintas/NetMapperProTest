import React, { useState } from 'react';
import axios from 'axios';
import {
  Plus, Trash2, Building2, Users, ShieldCheck, UserPlus, X, Eye, UserCog, Edit,
  MapPin, ChevronDown, ChevronRight, Layers, Globe, Mail, Phone, MapPinned,
  User as UserIcon, Lock, Network, Shield, Sparkles,
  CircleDot, Hash, Router, ToggleLeft, ToggleRight, Search,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_ENDPOINTS } from '../config';
import { User, Organization, Site } from '../types';

interface ConfirmModalState {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: (() => Promise<void>) | null;
    confirmText: string;
    type: "danger" | "success" | "warning" | "info";
}

const ORG_TYPES = [
    { value: 'corporate', label: 'Kurumsal / Şirket', icon: Building2, color: 'from-blue-500 to-indigo-600', bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
    { value: 'university', label: 'Üniversite', icon: Globe, color: 'from-violet-500 to-purple-600', bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/20' },
    { value: 'government', label: 'Kamu Kurumu', icon: Shield, color: 'from-emerald-500 to-teal-600', bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20' },
    { value: 'hospital', label: 'Sağlık Kuruluşu', icon: Plus, color: 'from-rose-500 to-pink-600', bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/20' },
    { value: 'isp', label: 'ISP / Telekom', icon: Router, color: 'from-amber-500 to-orange-600', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20' },
    { value: 'other', label: 'Diğer', icon: CircleDot, color: 'from-slate-400 to-slate-600', bg: 'bg-slate-500/10', text: 'text-slate-400', border: 'border-slate-500/20' },
];

const SITE_TYPES = [
    { value: 'campus', label: 'Kampüs', color: 'text-violet-400', bg: 'bg-violet-500/10' },
    { value: 'building', label: 'Bina', color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { value: 'branch', label: 'Şube', color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
    { value: 'datacenter', label: 'Veri Merkezi', color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { value: 'department', label: 'Departman', color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { value: 'floor', label: 'Kat', color: 'text-slate-400', bg: 'bg-slate-500/10' },
];

const ROLE_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
    admin: { label: 'Admin', color: 'text-rose-400', bg: 'bg-rose-500/10' },
    operator: { label: 'Operator', color: 'text-amber-400', bg: 'bg-amber-500/10' },
    viewer: { label: 'Viewer', color: 'text-sky-400', bg: 'bg-sky-500/10' },
};

const getOrgType = (type?: string) => ORG_TYPES.find(t => t.value === type) || ORG_TYPES[5];
const getSiteType = (type: string) => SITE_TYPES.find(t => t.value === type) || SITE_TYPES[2];

const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    exit: { opacity: 0 },
};

const modalVariants = {
    hidden: { opacity: 0, scale: 0.95, y: 20 },
    visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring' as const, damping: 25, stiffness: 300 } },
    exit: { opacity: 0, scale: 0.95, y: 20 },
};

const slideVariants = {
    hidden: { opacity: 0, x: 40 },
    visible: { opacity: 1, x: 0, transition: { type: 'spring' as const, damping: 25, stiffness: 300 } },
    exit: { opacity: 0, x: 40 },
};

const FormInput: React.FC<{
    label: string; icon?: React.ReactNode; required?: boolean;
    [key: string]: any;
}> = ({ label, icon, required, type, children, ...rest }) => {
    const isTextarea = type === 'textarea';
    const isSelect = type === 'select';
    return (
        <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                {label} {required && <span className="text-rose-400">*</span>}
            </label>
            <div className="relative group">
                {icon && (
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-cyan-400 transition-colors">
                        {icon}
                    </div>
                )}
                {isTextarea ? (
                    <textarea
                        {...rest}
                        className={`w-full bg-slate-950/80 border border-slate-700/60 rounded-xl text-sm text-white placeholder-slate-600 
                            focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 outline-none transition-all resize-none
                            ${icon ? 'pl-10' : 'pl-3.5'} pr-3.5 py-2.5`}
                    />
                ) : isSelect ? (
                    <select
                        {...rest}
                        className={`w-full bg-slate-950/80 border border-slate-700/60 rounded-xl text-sm text-white 
                            focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 outline-none transition-all appearance-none
                            ${icon ? 'pl-10' : 'pl-3.5'} pr-8 py-2.5`}
                    >
                        {children}
                    </select>
                ) : (
                    <input
                        type={type}
                        {...rest}
                        className={`w-full bg-slate-950/80 border border-slate-700/60 rounded-xl text-sm text-white placeholder-slate-600
                            focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 outline-none transition-all
                            ${icon ? 'pl-10' : 'pl-3.5'} pr-3.5 py-2.5 ${rest.disabled ? 'opacity-40 cursor-not-allowed' : ''} ${rest.className || ''}`}
                    />
                )}
                {isSelect && (
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" />
                )}
            </div>
        </div>
    );
};

const AdminOrganizations: React.FC = () => {
    const { user, organizations, refreshOrganizations } = useAuth();
    const toast = useToast();
    const [isOrgModalOpen, setIsOrgModalOpen] = useState(false);
    const [orgForm, setOrgForm] = useState<Partial<Organization>>({ name: "", description: "", org_type: "corporate" });
    const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
        isOpen: false, title: "", message: "", onConfirm: null, confirmText: "Onayla", type: "danger"
    });

    const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
    const [orgUsers, setOrgUsers] = useState<User[]>([]);
    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [newUser, setNewUser] = useState({ username: "", password: "", role: "viewer" });
    const [editingUser, setEditingUser] = useState<User | null>(null);

    const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
    const [siteOrg, setSiteOrg] = useState<Organization | null>(null);
    const [orgSites, setOrgSites] = useState<Site[]>([]);
    const [siteForm, setSiteForm] = useState({ name: "", site_type: "branch", location: "", description: "" });
    const [expandedSites, setExpandedSites] = useState<Set<number>>(new Set());

    const [isSegmentModalOpen, setIsSegmentModalOpen] = useState(false);
    const [selectedSite, setSelectedSite] = useState<Site | null>(null);
    const [segmentForm, setSegmentForm] = useState({ name: "", network_range: "", vlan_id: "", gateway_ip: "", description: "" });

    const filteredOrgs = organizations.filter(org =>
        org.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (org.description || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleOrgSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingOrg) {
                await axios.put(`${API_ENDPOINTS.ORGANIZATIONS}/${editingOrg.id}`, orgForm);
                toast.success("Kurum başarıyla güncellendi.");
            } else {
                await axios.post(`${API_ENDPOINTS.ORGANIZATIONS}`, orgForm);
                toast.success("Kurum başarıyla oluşturuldu.");
            }
            setOrgForm({ name: "", description: "", org_type: "corporate" });
            setEditingOrg(null);
            setIsOrgModalOpen(false);
            refreshOrganizations();
        } catch (err: any) {
            toast.error("İşlem başarısız: " + (err.response?.data?.detail || err.message));
        }
    };

    const openCreateOrgModal = () => {
        setEditingOrg(null);
        setOrgForm({ name: "", description: "", org_type: "corporate" });
        setIsOrgModalOpen(true);
    };

    const openEditOrgModal = (org: Organization) => {
        setEditingOrg(org);
        setOrgForm({
            name: org.name, description: org.description || "", org_type: org.org_type || "corporate",
            contact_person: org.contact_person || "", contact_email: org.contact_email || "",
            contact_phone: org.contact_phone || "", address: org.address || ""
        });
        setIsOrgModalOpen(true);
    };

    const handleToggleOrg = (id: number, isActive: boolean) => {
        const action = isActive ? "pasife almak" : "aktife almak";
        setConfirmModal({
            isOpen: true,
            title: `Kurum Durumu: ${isActive ? 'Pasif' : 'Aktif'}`,
            message: `Bu kurumu ${action} istediğinize emin misiniz?`,
            confirmText: isActive ? "Pasife Al" : "Aktif Et",
            type: isActive ? "danger" : "success",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.ORGANIZATIONS}/${id}`);
                    refreshOrganizations();
                    toast.success(`Kurum durumu güncellendi`);
                } catch (e: any) {
                    toast.error("İşlem başarısız: " + (e.response?.data?.detail || e.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    // --- User Management ---
    const openUserModal = async (org: Organization) => {
        setSelectedOrg(org);
        setIsUserModalOpen(true);
        await fetchOrgUsers(org.id);
    };

    const fetchOrgUsers = async (orgId: number) => {
        try {
            const res = await axios.get<User[]>(`${API_ENDPOINTS.AUTH}/organizations/my/users`);
            setOrgUsers(res.data.filter(u => u.organization_id === orgId));
        } catch (err) {
            console.error("Kullanıcılar yüklenemedi", err);
        }
    };

    const handleAddUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedOrg) return;
        if (editingUser) {
            try {
                const updateData: any = {};
                if (newUser.role !== editingUser.role) updateData.role = newUser.role;
                if (newUser.password) updateData.password = newUser.password;
                if (Object.keys(updateData).length === 0) {
                    toast.info("Değişiklik yapılmadı.");
                    setEditingUser(null);
                    setNewUser({ username: "", password: "", role: "viewer" });
                    return;
                }
                await axios.put(`${API_ENDPOINTS.AUTH}/users/${editingUser.id}`, updateData);
                fetchOrgUsers(selectedOrg.id);
                toast.success("Kullanıcı güncellendi!");
                setEditingUser(null);
                setNewUser({ username: "", password: "", role: "viewer" });
            } catch (err: any) {
                toast.error("Güncelleme hatası: " + (err.response?.data?.detail || err.message));
            }
            return;
        }
        try {
            await axios.post(`${API_ENDPOINTS.AUTH}/register`, { ...newUser, organization_id: selectedOrg.id });
            setNewUser({ username: "", password: "", role: "viewer" });
            fetchOrgUsers(selectedOrg.id);
            toast.success("Kullanıcı başarıyla eklendi!");
        } catch (err: any) {
            toast.error("Kullanıcı eklenemedi: " + (err.response?.data?.detail || err.message));
        }
    };

    const handleDeleteUser = (userId: number) => {
        setConfirmModal({
            isOpen: true, title: "Kullanıcıyı Sil",
            message: "Bu kullanıcıyı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.",
            confirmText: "Sil", type: "danger",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.AUTH}/users/${userId}`);
                    fetchOrgUsers(selectedOrg!.id);
                    toast.success("Kullanıcı silindi.");
                } catch (err: any) {
                    toast.error("Silme hatası: " + (err.response?.data?.detail || err.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    // --- Site Management ---
    const openSiteModal = async (org: Organization) => {
        setSiteOrg(org);
        setIsSiteModalOpen(true);
        await fetchOrgSites(org.id);
    };

    const fetchOrgSites = async (orgId: number) => {
        try {
            const res = await axios.get<Site[]>(`${API_ENDPOINTS.AUTH}/organizations/${orgId}/sites`);
            setOrgSites(res.data);
        } catch (err) {
            console.error("Alanlar yüklenemedi", err);
        }
    };

    const handleAddSite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!siteOrg) return;
        try {
            await axios.post(`${API_ENDPOINTS.AUTH}/organizations/${siteOrg.id}/sites`, siteForm);
            setSiteForm({ name: "", site_type: "branch", location: "", description: "" });
            fetchOrgSites(siteOrg.id);
            toast.success("Alan başarıyla eklendi!");
        } catch (err: any) {
            toast.error("Alan eklenemedi: " + (err.response?.data?.detail || err.message));  
        }
    };

    const handleDeleteSite = async (siteId: number) => {
        setConfirmModal({
            isOpen: true, title: "Alanı Sil",
            message: "Bu alanı ve altındaki tüm segmentleri silmek istediğinize emin misiniz?",
            confirmText: "Sil", type: "danger",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.AUTH}/sites/${siteId}`);
                    fetchOrgSites(siteOrg!.id);
                    toast.success("Alan silindi.");
                } catch (err: any) {
                    toast.error("Silme hatası: " + (err.response?.data?.detail || err.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    const toggleSiteExpand = (siteId: number) => {
        setExpandedSites(prev => {
            const next = new Set(prev);
            next.has(siteId) ? next.delete(siteId) : next.add(siteId);
            return next;
        });
    };

    // --- Segment Management ---
    const openSegmentModal = (site: Site) => {
        setSelectedSite(site);
        setSegmentForm({ name: "", network_range: "", vlan_id: "", gateway_ip: "", description: "" });
        setIsSegmentModalOpen(true);
    };

    const handleAddSegment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedSite) return;
        try {
            const payload = {
                ...segmentForm,
                vlan_id: segmentForm.vlan_id ? parseInt(segmentForm.vlan_id) : null
            };
            await axios.post(`${API_ENDPOINTS.AUTH}/sites/${selectedSite.id}/segments`, payload);
            setSegmentForm({ name: "", network_range: "", vlan_id: "", gateway_ip: "", description: "" });
            setIsSegmentModalOpen(false);
            fetchOrgSites(siteOrg!.id);
            toast.success("Segment eklendi!");
        } catch (err: any) {
            toast.error("Segment eklenemedi: " + (err.response?.data?.detail || err.message));
        }
    };

    const handleDeleteSegment = async (segmentId: number) => {
        setConfirmModal({
            isOpen: true, title: "Segmenti Sil",
            message: "Bu segmenti silmek istediğinize emin misiniz?",
            confirmText: "Sil", type: "danger",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.AUTH}/segments/${segmentId}`);
                    fetchOrgSites(siteOrg!.id);
                    toast.success("Segment silindi.");
                } catch (err: any) {
                    toast.error("Silme hatası: " + (err.response?.data?.detail || err.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    if (!user?.is_superuser) {
        return (
            <div className="h-full flex items-center justify-center">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center">
                    <div className="w-20 h-20 rounded-2xl bg-red-500/10 flex items-center justify-center mx-auto mb-6">
                        <ShieldCheck size={40} className="text-red-500" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">Yetkisiz Erişim</h2>
                    <p className="text-slate-400 max-w-xs">Bu sayfayı görüntülemek için Süper Yönetici yetkisine sahip olmalısınız.</p>
                </motion.div>
            </div>
        );
    }

    const activeOrgs = organizations.filter(o => o.is_active).length;
    const totalOrgs = organizations.length;

    return (
        <div className="h-full overflow-y-auto bg-slate-950">
            {/* Hero Header */}
            <div className="relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-violet-500/5" />
                <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/3 rounded-full blur-3xl" />
                <div className="relative px-8 pt-8 pb-6">
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-3 mb-3">
                                <div className="p-2.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20 border border-cyan-500/10">
                                    <Building2 className="text-cyan-400" size={26} />
                                </div>
                                <div>
                                    <h1 className="text-2xl font-bold text-white tracking-tight">Kurum Yönetimi</h1>
                                    <p className="text-sm text-slate-500">Kurumları, alanları ve ağ segmentlerini yönetin</p>
                                </div>
                            </div>
                            {/* Stats */}
                            <div className="flex items-center gap-4 mt-4">
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/60">
                                    <div className="w-2 h-2 rounded-full bg-emerald-400" />
                                    <span className="text-xs text-slate-400"><span className="text-white font-semibold">{activeOrgs}</span> Aktif</span>
                                </div>
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/60">
                                    <div className="w-2 h-2 rounded-full bg-slate-500" />
                                    <span className="text-xs text-slate-400"><span className="text-white font-semibold">{totalOrgs - activeOrgs}</span> Pasif</span>
                                </div>
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/60 border border-slate-800/60">
                                    <Building2 size={12} className="text-cyan-400" />
                                    <span className="text-xs text-slate-400"><span className="text-white font-semibold">{totalOrgs}</span> Toplam</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            {/* Search */}
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                                <input
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Kurum ara..."
                                    className="bg-slate-900/80 border border-slate-800/60 rounded-xl text-sm text-white placeholder-slate-600 pl-9 pr-4 py-2.5 w-52 focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/10 outline-none transition-all"
                                />
                            </div>
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                onClick={openCreateOrgModal}
                                className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 shadow-lg shadow-cyan-500/20 transition-all font-medium text-sm"
                            >
                                <Plus size={18} />
                                Yeni Kurum
                            </motion.button>
                        </div>
                    </motion.div>
                </div>
            </div>

            {/* Organization Cards Grid */}
            <div className="px-8 pb-8">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    <AnimatePresence mode="popLayout">
                        {filteredOrgs.map((org, idx) => {
                            const orgType = getOrgType(org.org_type);
                            const OrgIcon = orgType.icon;
                            return (
                                <motion.div
                                    key={org.id}
                                    layout
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.95 }}
                                    transition={{ delay: idx * 0.05 }}
                                    className={`group relative rounded-2xl overflow-hidden transition-all duration-300
                                        ${!org.is_active ? 'opacity-50' : ''}
                                        bg-slate-900/80 border border-slate-800/60 hover:border-slate-700/80 hover:shadow-xl hover:shadow-cyan-500/5`}
                                >
                                    {/* Gradient accent line */}
                                    <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${orgType.color} opacity-60 group-hover:opacity-100 transition-opacity`} />

                                    <div className="p-5">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className={`p-2.5 rounded-xl ${orgType.bg} border ${orgType.border} transition-all group-hover:scale-105`}>
                                                <OrgIcon size={22} className={orgType.text} />
                                            </div>
                                            <div className="flex gap-1">
                                                <motion.button whileHover={{ scale: 1.1 }} onClick={() => openEditOrgModal(org)}
                                                    className="p-2 text-slate-500 hover:text-white hover:bg-slate-800/80 rounded-lg transition-all" title="Düzenle">
                                                    <Edit size={15} />
                                                </motion.button>
                                                <motion.button whileHover={{ scale: 1.1 }} onClick={() => openUserModal(org)}
                                                    className="p-2 text-slate-500 hover:text-violet-400 hover:bg-violet-500/10 rounded-lg transition-all" title="Kullanıcılar">
                                                    <Users size={15} />
                                                </motion.button>
                                                <motion.button whileHover={{ scale: 1.1 }} onClick={() => openSiteModal(org)}
                                                    className="p-2 text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-all" title="Alanlar & Segmentler">
                                                    <MapPin size={15} />
                                                </motion.button>
                                                <motion.button whileHover={{ scale: 1.1 }} onClick={() => handleToggleOrg(org.id, org.is_active)}
                                                    className={`p-2 rounded-lg transition-all ${org.is_active ? 'text-slate-500 hover:text-red-400 hover:bg-red-500/10' : 'text-emerald-600 hover:text-emerald-400 hover:bg-emerald-500/10'}`}
                                                    title={org.is_active ? "Pasife Al" : "Aktif Et"}>
                                                    {org.is_active ? <ToggleRight size={15} /> : <ToggleLeft size={15} />}
                                                </motion.button>
                                            </div>
                                        </div>

                                        <h3 className="text-[15px] font-bold text-white mb-1 flex items-center gap-2">
                                            {org.name}
                                            {!org.is_active && (
                                                <span className="text-[9px] bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded-md border border-red-500/20 font-semibold">
                                                    PASIF
                                                </span>
                                            )}
                                        </h3>
                                        <p className="text-xs text-slate-500 mb-4 line-clamp-2 min-h-[32px] leading-relaxed">
                                            {org.description || "Açıklama eklenmemiş."}
                                        </p>

                                        {/* Contact Info */}
                                        {(org.contact_person || org.contact_email) && (
                                            <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
                                                {org.contact_person && (
                                                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                                        <UserIcon size={10} /> {org.contact_person}
                                                    </span>
                                                )}
                                                {org.contact_email && (
                                                    <span className="text-[10px] text-slate-500 flex items-center gap-1">
                                                        <Mail size={10} /> {org.contact_email}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Card Footer */}
                                    <div className="px-5 py-3 bg-slate-950/40 border-t border-slate-800/40 flex items-center justify-between">
                                        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md ${orgType.bg} ${orgType.text} text-[10px] font-semibold border ${orgType.border}`}>
                                            <OrgIcon size={10} />
                                            {orgType.label}
                                        </div>
                                        <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold
                                            ${org.is_active
                                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                                : 'bg-red-500/10 text-red-400 border border-red-500/20'
                                            }`}
                                        >
                                            <div className={`w-1.5 h-1.5 rounded-full ${org.is_active ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                            {org.is_active ? 'Aktif' : 'Devre Dışı'}
                                        </span>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>

                    {/* Add New Card */}
                    <motion.div
                        whileHover={{ scale: 1.02 }}
                        onClick={openCreateOrgModal}
                        className="border-2 border-dashed border-slate-800/60 rounded-2xl flex flex-col items-center justify-center text-slate-600 hover:border-cyan-500/30 hover:text-cyan-400 cursor-pointer transition-all min-h-[240px] group"
                    >
                        <div className="w-16 h-16 rounded-2xl bg-slate-900/60 flex items-center justify-center mb-4 group-hover:bg-cyan-500/10 transition-all group-hover:scale-110">
                            <Plus size={28} className="opacity-40 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <span className="font-medium text-sm">Yeni Kurum Ekle</span>
                        <span className="text-[10px] mt-1 text-slate-700 group-hover:text-slate-500">Kurumunuzu tanımlayın</span>
                    </motion.div>
                </div>
            </div>

            {/* ========== ORGANIZATION CREATE/EDIT MODAL ========== */}
            <AnimatePresence>
                {isOrgModalOpen && (
                    <motion.div variants={overlayVariants} initial="hidden" animate="visible" exit="exit"
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md" onClick={() => setIsOrgModalOpen(false)}>
                        <motion.div variants={modalVariants} onClick={e => e.stopPropagation()}
                            className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl w-full max-w-lg shadow-2xl shadow-black/40 overflow-hidden">
                            {/* Modal Header */}
                            <div className="relative px-6 pt-6 pb-4">
                                <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${editingOrg ? 'from-amber-500 to-orange-500' : 'from-cyan-500 to-blue-500'}`} />
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-xl ${editingOrg ? 'bg-amber-500/10 border border-amber-500/20' : 'bg-cyan-500/10 border border-cyan-500/20'}`}>
                                            {editingOrg ? <Edit size={18} className="text-amber-400" /> : <Sparkles size={18} className="text-cyan-400" />}
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-bold text-white">{editingOrg ? 'Kurumu Düzenle' : 'Yeni Kurum Oluştur'}</h2>
                                            <p className="text-[11px] text-slate-500">{editingOrg ? 'Kurum bilgilerini güncelleyin' : 'Yeni bir kurum tanımlayın'}</p>
                                        </div>
                                    </div>
                                    <button onClick={() => setIsOrgModalOpen(false)} className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>
                            <form onSubmit={handleOrgSubmit} className="px-6 pb-6">
                                <div className="space-y-4">
                                    <FormInput label="Kurum Adı" required icon={<Building2 size={14} />}
                                        value={orgForm.name || ''} onChange={(e: any) => setOrgForm({ ...orgForm, name: e.target.value })}
                                        placeholder="Örn: ABC Üniversitesi" />
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormInput label="Kurum Tipi" type="select" icon={<Globe size={14} />}
                                            value={orgForm.org_type || 'corporate'} onChange={(e: any) => setOrgForm({ ...orgForm, org_type: e.target.value })}>
                                            {ORG_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                                        </FormInput>
                                        <FormInput label="İletişim Kişisi" icon={<UserIcon size={14} />}
                                            value={orgForm.contact_person || ''} onChange={(e: any) => setOrgForm({ ...orgForm, contact_person: e.target.value })}
                                            placeholder="Ad Soyad" />
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormInput label="E-posta" icon={<Mail size={14} />} type="email"
                                            value={orgForm.contact_email || ''} onChange={(e: any) => setOrgForm({ ...orgForm, contact_email: e.target.value })}
                                            placeholder="admin@kurum.com" />
                                        <FormInput label="Telefon" icon={<Phone size={14} />}
                                            value={orgForm.contact_phone || ''} onChange={(e: any) => setOrgForm({ ...orgForm, contact_phone: e.target.value })}
                                            placeholder="+90 ..." />
                                    </div>
                                    <FormInput label="Adres" icon={<MapPinned size={14} />}
                                        value={orgForm.address || ''} onChange={(e: any) => setOrgForm({ ...orgForm, address: e.target.value })}
                                        placeholder="Şehir / İlçe" />
                                    <FormInput label="Açıklama" type="textarea" rows={2}
                                        value={orgForm.description || ''} onChange={(e: any) => setOrgForm({ ...orgForm, description: e.target.value })}
                                        placeholder="Kurum hakkında kısa bilgi..." />
                                </div>
                                <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-800/50">
                                    <button type="button" onClick={() => setIsOrgModalOpen(false)}
                                        className="px-5 py-2.5 text-sm text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-xl transition-all">
                                        İptal
                                    </button>
                                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit"
                                        className={`px-6 py-2.5 text-sm text-white rounded-xl font-semibold shadow-lg flex items-center gap-2 transition-all
                                            ${editingOrg
                                                ? 'bg-gradient-to-r from-amber-500 to-orange-600 shadow-amber-500/20 hover:shadow-amber-500/30'
                                                : 'bg-gradient-to-r from-cyan-500 to-blue-600 shadow-cyan-500/20 hover:shadow-cyan-500/30'
                                            }`}>
                                        {editingOrg ? <><Edit size={14} /> Güncelle</> : <><Plus size={14} /> Oluştur</>}
                                    </motion.button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ========== USER MANAGEMENT SLIDE PANEL ========== */}
            <AnimatePresence>
                {isUserModalOpen && selectedOrg && (
                    <motion.div variants={overlayVariants} initial="hidden" animate="visible" exit="exit"
                        className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={() => { setIsUserModalOpen(false); setEditingUser(null); setNewUser({ username: "", password: "", role: "viewer" }); }}>
                        <motion.div variants={slideVariants} onClick={e => e.stopPropagation()}
                            className="bg-slate-900/98 backdrop-blur-xl border-l border-slate-700/50 w-full max-w-xl shadow-2xl shadow-black/50 flex flex-col h-full">
                            {/* Header */}
                            <div className="px-6 py-5 border-b border-slate-800/60">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20">
                                            <Users size={20} className="text-violet-400" />
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-bold text-white">Kullanıcı Yönetimi</h2>
                                            <p className="text-xs text-slate-500">
                                                <span className="text-violet-400 font-medium">{selectedOrg.name}</span> kurumu
                                            </p>
                                        </div>
                                    </div>
                                    <button onClick={() => { setIsUserModalOpen(false); setEditingUser(null); setNewUser({ username: "", password: "", role: "viewer" }); }}
                                        className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                                {/* Add/Edit User Form */}
                                <div className={`rounded-xl border overflow-hidden transition-all ${editingUser ? 'border-amber-500/30 bg-amber-500/5' : 'border-slate-800/60 bg-slate-950/50'}`}>
                                    <div className={`px-4 py-3 border-b ${editingUser ? 'border-amber-500/20 bg-amber-500/5' : 'border-slate-800/40'}`}>
                                        <h3 className="text-xs font-bold flex items-center gap-2 uppercase tracking-wider">
                                            {editingUser ? (
                                                <><UserCog size={13} className="text-amber-400" /> <span className="text-amber-400">Düzenle: {editingUser.username}</span></>
                                            ) : (
                                                <><UserPlus size={13} className="text-emerald-400" /> <span className="text-slate-300">Yeni Kullanıcı</span></>
                                            )}
                                        </h3>
                                    </div>
                                    <form onSubmit={handleAddUser} className="p-4 space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <FormInput label="Kullanıcı Adı" required icon={<UserIcon size={14} />}
                                                disabled={!!editingUser} value={newUser.username}
                                                onChange={(e: any) => setNewUser({ ...newUser, username: e.target.value })} />
                                            <FormInput label={editingUser ? 'Yeni Şifre' : 'Şifre'} required={!editingUser}
                                                icon={<Lock size={14} />} type="password" value={newUser.password}
                                                onChange={(e: any) => setNewUser({ ...newUser, password: e.target.value })} />
                                        </div>
                                        <div className="flex items-end gap-3">
                                            <div className="flex-1">
                                                <FormInput label="Rol" type="select" icon={<Shield size={14} />}
                                                    value={newUser.role} onChange={(e: any) => setNewUser({ ...newUser, role: e.target.value })}>
                                                    <option value="viewer">Viewer</option>
                                                    <option value="operator">Operator</option>
                                                    <option value="admin">Admin</option>
                                                </FormInput>
                                            </div>
                                            <div className="flex gap-2 pb-0.5">
                                                {editingUser && (
                                                    <button type="button" onClick={() => { setEditingUser(null); setNewUser({ username: "", password: "", role: "viewer" }); }}
                                                        className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl transition-colors">
                                                        İptal
                                                    </button>
                                                )}
                                                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit"
                                                    className={`px-5 py-2.5 text-xs text-white font-semibold rounded-xl shadow-lg transition-all
                                                        ${editingUser
                                                            ? 'bg-gradient-to-r from-amber-500 to-orange-600 shadow-amber-500/20'
                                                            : 'bg-gradient-to-r from-emerald-500 to-green-600 shadow-emerald-500/20'
                                                        }`}>
                                                    {editingUser ? 'Güncelle' : 'Ekle'}
                                                </motion.button>
                                            </div>
                                        </div>
                                    </form>
                                </div>

                                {/* User List */}
                                <div>
                                    <h3 className="text-[10px] font-bold text-slate-500 mb-3 uppercase tracking-wider flex items-center gap-2">
                                        <Users size={11} /> Kayıtlı Kullanıcılar
                                        <span className="ml-auto text-slate-600">{orgUsers.length}</span>
                                    </h3>
                                    <div className="space-y-2">
                                        {orgUsers.length === 0 ? (
                                            <div className="text-center py-10 text-slate-600">
                                                <Users size={28} className="mx-auto mb-3 opacity-30" />
                                                <p className="text-xs">Bu kurumda henüz kullanıcı yok.</p>
                                            </div>
                                        ) : orgUsers.map(u => {
                                            const roleConf = ROLE_CONFIG[u.role] || ROLE_CONFIG.viewer;
                                            return (
                                                <motion.div key={u.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                                    className="flex items-center justify-between bg-slate-800/30 p-3.5 rounded-xl border border-slate-800/50 group hover:border-slate-700/60 transition-all">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-9 h-9 rounded-xl ${roleConf.bg} flex items-center justify-center font-bold text-sm ${roleConf.color}`}>
                                                            {u.username.charAt(0).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <div className="text-sm font-semibold text-white flex items-center gap-2">
                                                                {u.username}
                                                                {u.is_superuser && (
                                                                    <span className="text-[8px] bg-purple-500/10 text-purple-400 px-1.5 py-0.5 rounded-md border border-purple-500/20 font-bold">
                                                                        SUPER
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <span className={`text-[10px] ${roleConf.color} font-medium`}>{roleConf.label}</span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button onClick={() => { setEditingUser(u); setNewUser({ username: u.username, password: "", role: u.role }); }}
                                                            className="p-2 text-slate-500 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition-all"><Edit size={14} /></button>
                                                        {!u.is_superuser && (
                                                            <button onClick={() => handleDeleteUser(u.id)}
                                                                className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={14} /></button>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ========== SITE & SEGMENT MANAGEMENT SLIDE PANEL ========== */}
            <AnimatePresence>
                {isSiteModalOpen && siteOrg && (
                    <motion.div variants={overlayVariants} initial="hidden" animate="visible" exit="exit"
                        className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={() => setIsSiteModalOpen(false)}>
                        <motion.div variants={slideVariants} onClick={e => e.stopPropagation()}
                            className="bg-slate-900/98 backdrop-blur-xl border-l border-slate-700/50 w-full max-w-2xl shadow-2xl shadow-black/50 flex flex-col h-full">
                            {/* Header */}
                            <div className="px-6 py-5 border-b border-slate-800/60">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                                            <MapPin size={20} className="text-cyan-400" />
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-bold text-white">Alan & Segment Yönetimi</h2>
                                            <p className="text-xs text-slate-500">
                                                <span className="text-cyan-400 font-medium">{siteOrg.name}</span> kurumu
                                            </p>
                                        </div>
                                    </div>
                                    <button onClick={() => setIsSiteModalOpen(false)}
                                        className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                                {/* Add Site Form */}
                                <div className="rounded-xl border border-slate-800/60 bg-slate-950/50 overflow-hidden">
                                    <div className="px-4 py-3 border-b border-slate-800/40 flex items-center gap-2">
                                        <Plus size={13} className="text-emerald-400" />
                                        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Yeni Alan Ekle</h3>
                                    </div>
                                    <form onSubmit={handleAddSite} className="p-4 space-y-3">
                                        <div className="grid grid-cols-3 gap-3">
                                            <FormInput label="Alan Adı" required icon={<MapPin size={14} />}
                                                value={siteForm.name} onChange={(e: any) => setSiteForm({ ...siteForm, name: e.target.value })}
                                                placeholder="Merkez Kampus" />
                                            <FormInput label="Tip" type="select" icon={<Building2 size={14} />}
                                                value={siteForm.site_type} onChange={(e: any) => setSiteForm({ ...siteForm, site_type: e.target.value })}>
                                                {SITE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                                            </FormInput>
                                            <FormInput label="Konum" icon={<MapPinned size={14} />}
                                                value={siteForm.location} onChange={(e: any) => setSiteForm({ ...siteForm, location: e.target.value })}
                                                placeholder="İstanbul" />
                                        </div>
                                        <div className="flex justify-end">
                                            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit"
                                                className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-green-600 text-white text-xs font-semibold rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-1.5">
                                                <Plus size={13} /> Ekle
                                            </motion.button>
                                        </div>
                                    </form>
                                </div>

                                {/* Site List */}
                                {orgSites.length === 0 ? (
                                    <div className="text-center py-16 text-slate-600">
                                        <div className="w-16 h-16 rounded-2xl bg-slate-800/30 flex items-center justify-center mx-auto mb-4">
                                            <MapPin size={28} className="opacity-30" />
                                        </div>
                                        <p className="text-sm font-medium">Henüz alan tanımlanmamış</p>
                                        <p className="text-xs mt-1 text-slate-700">Yukarıdaki formu kullanarak ilk alanınızı ekleyin</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {orgSites.map(site => {
                                            const sType = getSiteType(site.site_type);
                                            const isExpanded = expandedSites.has(site.id);
                                            const segCount = site.segments?.length || 0;
                                            return (
                                                <motion.div key={site.id} layout className="rounded-xl border border-slate-800/50 overflow-hidden bg-slate-800/20">
                                                    {/* Site Row */}
                                                    <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-slate-800/30 transition-colors"
                                                        onClick={() => toggleSiteExpand(site.id)}>
                                                        <motion.div animate={{ rotate: isExpanded ? 90 : 0 }} transition={{ duration: 0.2 }}>
                                                            <ChevronRight size={14} className="text-slate-600" />
                                                        </motion.div>
                                                        <div className={`p-2 rounded-lg ${sType.bg}`}>
                                                            <MapPin size={16} className={sType.color} />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-sm font-semibold text-white flex items-center gap-2">
                                                                {site.name}
                                                                <span className={`text-[9px] px-1.5 py-0.5 rounded-md ${sType.bg} ${sType.color} font-semibold`}>
                                                                    {sType.label}
                                                                </span>
                                                            </div>
                                                            <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5">
                                                                {site.location && <span className="flex items-center gap-0.5"><MapPinned size={9} /> {site.location}</span>}
                                                                {segCount > 0 && <span className="flex items-center gap-0.5"><Layers size={9} /> {segCount} segment</span>}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            <motion.button whileHover={{ scale: 1.1 }}
                                                                onClick={(e) => { e.stopPropagation(); openSegmentModal(site); }}
                                                                className="p-2 text-slate-500 hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-all" title="Segment Ekle">
                                                                <Plus size={14} />
                                                            </motion.button>
                                                            <motion.button whileHover={{ scale: 1.1 }}
                                                                onClick={(e) => { e.stopPropagation(); handleDeleteSite(site.id); }}
                                                                className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all" title="Sil">
                                                                <Trash2 size={14} />
                                                            </motion.button>
                                                        </div>
                                                    </div>

                                                    {/* Segments Expandable */}
                                                    <AnimatePresence>
                                                        {isExpanded && site.segments && site.segments.length > 0 && (
                                                            <motion.div
                                                                initial={{ height: 0, opacity: 0 }}
                                                                animate={{ height: 'auto', opacity: 1 }}
                                                                exit={{ height: 0, opacity: 0 }}
                                                                transition={{ duration: 0.2 }}
                                                                className="overflow-hidden"
                                                            >
                                                                <div className="border-t border-slate-800/40 bg-slate-900/30 px-4 py-3 space-y-2">
                                                                    {site.segments.map(seg => (
                                                                        <div key={seg.id} className="flex items-center justify-between bg-slate-800/40 rounded-lg px-3.5 py-2.5 border border-slate-700/30 group hover:border-slate-600/40 transition-all">
                                                                            <div className="flex items-center gap-3">
                                                                                <div className="p-1.5 rounded-md bg-teal-500/10">
                                                                                    <Network size={13} className="text-teal-400" />
                                                                                </div>
                                                                                <div>
                                                                                    <span className="text-xs font-semibold text-slate-200">{seg.name}</span>
                                                                                    <div className="flex items-center gap-2 mt-0.5">
                                                                                        {seg.network_range && (
                                                                                            <span className="text-[10px] font-mono text-teal-400/80 bg-teal-500/8 px-1.5 py-0.5 rounded">
                                                                                                {seg.network_range}
                                                                                            </span>
                                                                                        )}
                                                                                        {seg.vlan_id && (
                                                                                            <span className="text-[10px] text-amber-400/80 flex items-center gap-0.5">
                                                                                                <Hash size={8} /> VLAN {seg.vlan_id}
                                                                                            </span>
                                                                                        )}
                                                                                        {seg.gateway_ip && (
                                                                                            <span className="text-[10px] text-slate-500 flex items-center gap-0.5">
                                                                                                <Router size={8} /> {seg.gateway_ip}
                                                                                            </span>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                            <button onClick={() => handleDeleteSegment(seg.id)}
                                                                                className="p-1.5 text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all">
                                                                                <Trash2 size={12} />
                                                                            </button>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>

                                                    {/* Empty segment state when expanded */}
                                                    <AnimatePresence>
                                                        {isExpanded && (!site.segments || site.segments.length === 0) && (
                                                            <motion.div
                                                                initial={{ height: 0, opacity: 0 }}
                                                                animate={{ height: 'auto', opacity: 1 }}
                                                                exit={{ height: 0, opacity: 0 }}
                                                                className="overflow-hidden"
                                                            >
                                                                <div className="border-t border-slate-800/40 bg-slate-900/20 px-4 py-4 text-center">
                                                                    <p className="text-[11px] text-slate-600">Bu alanda henüz segment yok</p>
                                                                    <button onClick={() => openSegmentModal(site)}
                                                                        className="text-[11px] text-cyan-500 hover:text-cyan-400 mt-1 font-medium">
                                                                        + Segment Ekle
                                                                    </button>
                                                                </div>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ========== SEGMENT ADD MODAL ========== */}
            <AnimatePresence>
                {isSegmentModalOpen && selectedSite && (
                    <motion.div variants={overlayVariants} initial="hidden" animate="visible" exit="exit"
                        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-md" onClick={() => setIsSegmentModalOpen(false)}>
                        <motion.div variants={modalVariants} onClick={e => e.stopPropagation()}
                            className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl w-full max-w-md shadow-2xl shadow-black/40 overflow-hidden">
                            <div className="relative px-6 pt-6 pb-4">
                                <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-500 to-cyan-500" />
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-xl bg-teal-500/10 border border-teal-500/20">
                                            <Network size={18} className="text-teal-400" />
                                        </div>
                                        <div>
                                            <h2 className="text-lg font-bold text-white">Segment Ekle</h2>
                                            <p className="text-[11px] text-slate-500">
                                                <span className="text-teal-400 font-medium">{selectedSite.name}</span> alanına
                                            </p>
                                        </div>
                                    </div>
                                    <button onClick={() => setIsSegmentModalOpen(false)}
                                        className="p-2 text-slate-500 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>
                            <form onSubmit={handleAddSegment} className="px-6 pb-6 space-y-4">
                                <FormInput label="Segment Adı" required icon={<Layers size={14} />}
                                    value={segmentForm.name} onChange={(e: any) => setSegmentForm({ ...segmentForm, name: e.target.value })}
                                    placeholder="Sunucu VLAN" />
                                <div className="grid grid-cols-2 gap-4">
                                    <FormInput label="Ağ Aralığı (CIDR)" icon={<Network size={14} />}
                                        value={segmentForm.network_range} onChange={(e: any) => setSegmentForm({ ...segmentForm, network_range: e.target.value })}
                                        placeholder="10.1.1.0/24" className="font-mono" />
                                    <FormInput label="VLAN ID" icon={<Hash size={14} />} type="number"
                                        value={segmentForm.vlan_id} onChange={(e: any) => setSegmentForm({ ...segmentForm, vlan_id: e.target.value })}
                                        placeholder="100" />
                                </div>
                                <FormInput label="Gateway IP" icon={<Router size={14} />}
                                    value={segmentForm.gateway_ip} onChange={(e: any) => setSegmentForm({ ...segmentForm, gateway_ip: e.target.value })}
                                    placeholder="10.1.1.1" className="font-mono" />
                                <FormInput label="Açıklama" type="textarea" rows={2}
                                    value={segmentForm.description} onChange={(e: any) => setSegmentForm({ ...segmentForm, description: e.target.value })}
                                    placeholder="Segment hakkında kısa bilgi..." />
                                <div className="flex justify-end gap-3 pt-2 border-t border-slate-800/50">
                                    <button type="button" onClick={() => setIsSegmentModalOpen(false)}
                                        className="px-5 py-2.5 text-sm text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-xl transition-all">
                                        İptal
                                    </button>
                                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit"
                                        className="px-6 py-2.5 bg-gradient-to-r from-teal-500 to-cyan-600 text-white text-sm font-semibold rounded-xl shadow-lg shadow-teal-500/20 flex items-center gap-2">
                                        <Plus size={14} /> Ekle
                                    </motion.button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ========== CONFIRM MODAL ========== */}
            <AnimatePresence>
                {confirmModal.isOpen && (
                    <motion.div variants={overlayVariants} initial="hidden" animate="visible" exit="exit"
                        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-md">
                        <motion.div variants={modalVariants}
                            className="bg-slate-900/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6 w-full max-w-sm shadow-2xl shadow-black/40 overflow-hidden">
                            <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${confirmModal.type === 'danger' ? 'from-red-500 to-rose-500' : 'from-emerald-500 to-green-500'}`} />
                            <div className="flex items-center gap-3 mb-4">
                                <div className={`p-2.5 rounded-xl ${confirmModal.type === 'danger' ? 'bg-red-500/10 border border-red-500/20' : 'bg-emerald-500/10 border border-emerald-500/20'}`}>
                                    {confirmModal.type === 'danger' ? <Trash2 size={18} className="text-red-400" /> : <Eye size={18} className="text-emerald-400" />}
                                </div>
                                <h3 className="text-lg font-bold text-white">{confirmModal.title}</h3>
                            </div>
                            <p className="text-slate-400 text-sm mb-6 leading-relaxed">{confirmModal.message}</p>
                            <div className="flex justify-end gap-3">
                                <button onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                                    className="px-5 py-2.5 text-sm text-slate-400 hover:text-white hover:bg-slate-800/60 rounded-xl transition-all">
                                    İptal
                                </button>
                                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                    onClick={confirmModal.onConfirm!}
                                    className={`px-5 py-2.5 text-sm text-white font-semibold rounded-xl shadow-lg flex items-center gap-2
                                        ${confirmModal.type === 'danger'
                                            ? 'bg-gradient-to-r from-red-500 to-rose-600 shadow-red-500/20'
                                            : 'bg-gradient-to-r from-emerald-500 to-green-600 shadow-emerald-500/20'
                                        }`}>
                                    {confirmModal.confirmText}
                                </motion.button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default AdminOrganizations;
