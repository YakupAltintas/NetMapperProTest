import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Trash2, Building2, Users, FolderPlus, ShieldCheck, UserPlus, X, Eye, UserCog, Edit } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { API_ENDPOINTS } from '../config';
import { User, Project } from '../types';

interface ConfirmModalState {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: (() => Promise<void>) | null;
    confirmText: string;
    type: "danger" | "success" | "warning" | "info";
}

const AdminProjects: React.FC = () => {
    const { user, projects, refreshProjects } = useAuth();
    const toast = useToast();
    const [isProjectModalOpen, setIsProjectModalOpen] = useState<boolean>(false);
    const [projectForm, setProjectForm] = useState<{ name: string; description: string }>({ name: "", description: "" });
    const [editingProject, setEditingProject] = useState<Project | null>(null);
    
    // Confirmation Modal State
    const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
        isOpen: false,
        title: "",
        message: "",
        onConfirm: null,
        confirmText: "Onayla",
        type: "danger" // danger, warning, info
    });

    // User Management State
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [projectUsers, setProjectUsers] = useState<User[]>([]);
    const [isUserModalOpen, setIsUserModalOpen] = useState<boolean>(false);
    const [newUser, setNewUser] = useState({ username: "", password: "", role: "viewer" });
    const [editingUser, setEditingUser] = useState<User | null>(null); // For Edit Mode

    const [loading, setLoading] = useState<boolean>(false);

    const handleProjectSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingProject) {
                // Update
                await axios.put(`${API_ENDPOINTS.AUTH}/projects/${editingProject.id}`, projectForm);
                toast.success("Proje başarıyla güncellendi.");
            } else {
                // Create
                await axios.post(`${API_ENDPOINTS.AUTH}/projects`, projectForm);
                toast.success("Proje başarıyla oluşturuldu.");
            }
            
            setProjectForm({ name: "", description: "" });
            setEditingProject(null);
            setIsProjectModalOpen(false);
            refreshProjects(); // Update global state
        } catch (err: any) {
            toast.error("İşlem başarısız: " + (err.response?.data?.detail || err.message));
        }
    };

    const openCreateModal = () => {
        setEditingProject(null);
        setProjectForm({ name: "", description: "" });
        setIsProjectModalOpen(true);
    };

    const openEditModal = (proj: Project) => {
        setEditingProject(proj);
        setProjectForm({ name: proj.name, description: proj.description || "" });
        setIsProjectModalOpen(true);
    };

    const handleDeleteProject = (id: number, currentStatus: boolean) => {
        const action = currentStatus ? "pasife almak" : "aktife almak";
        
        setConfirmModal({
            isOpen: true,
            title: `Proje Durumu: ${currentStatus ? 'Pasif' : 'Aktif'}`,
            message: `Bu projeyi ${action} istediğinize emin misiniz?`,
            confirmText: currentStatus ? "Pasife Al" : "Aktif Et",
            type: currentStatus ? "danger" : "success",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.AUTH}/projects/${id}`);
                    refreshProjects();
                    toast.success(`Proje durumu güncellendi: ${currentStatus ? 'Pasif' : 'Aktif'}`);
                } catch (e: any) {
                    toast.error("İşlem başarısız: " + (e.response?.data?.detail || e.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    // --- User Management Functions ---
    
    const openUserModal = async (project: Project) => {
        setSelectedProject(project);
        setIsUserModalOpen(true);
        await fetchProjectUsers(project.id);
    };

    const fetchProjectUsers = async (projectId: number) => {
        // API endpoint: Normalde /projects/{id}/users gibi olmalı ama şimdilik filtreli çekebiliriz
        // Ancak backend'de /projects/my/users endpoint'i var, superuser için bunu kullanabiliriz
        // Ama backend rotası şu an current_user.project_id'ye bakıyor. Superuser için parametre almalıydı.
        // Backend'e küçük bir güncelleme gerekebilir veya client side filter yaparız (tüm userları çekip)
        // Şimdilik tüm kullanıcıları çekip filtreleyelim (Superuser yetkisiyle)
        try {
             // Superuser olduğumuz için /api/v1/auth/projects/my/users tüm userları dönecek (backend'de öyle ayarladık)
             const res = await axios.get<User[]>(`${API_ENDPOINTS.AUTH}/projects/my/users`);
             const filtered = res.data.filter(u => u.project_id === projectId);
             setProjectUsers(filtered);
        } catch (err) {
            console.error("Kullanıcılar yüklenemedi", err);
        }
    };

    const handleAddUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedProject) return;

        // If editingUser is set, update instead of create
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
                fetchProjectUsers(selectedProject.id);
                toast.success("Kullanıcı güncellendi!");
                setEditingUser(null);
                setNewUser({ username: "", password: "", role: "viewer" });
            } catch (err: any) {
                toast.error("Güncelleme hatası: " + (err.response?.data?.detail || err.message));
            }
            return;
        }

        try {
            await axios.post(`${API_ENDPOINTS.AUTH}/register`, {
                ...newUser,
                project_id: selectedProject.id
            });
            setNewUser({ username: "", password: "", role: "viewer" });
            fetchProjectUsers(selectedProject.id);
            toast.success("Kullanıcı başarıyla eklendi!");
        } catch (err: any) {
            toast.error("Kullanıcı eklenemedi: " + (err.response?.data?.detail || err.message));
        }
    };

    const handleDeleteUser = (userId: number) => {
        setConfirmModal({
            isOpen: true,
            title: "Kullanıcı Sil",
            message: "Bu kullanıcıyı silmek istediğinize emin misiniz? Bu işlem geri alınamaz.",
            confirmText: "Sil",
            type: "danger",
            onConfirm: async () => {
                try {
                    await axios.delete(`${API_ENDPOINTS.AUTH}/users/${userId}`);
                    fetchProjectUsers(selectedProject!.id);
                    toast.success("Kullanıcı silindi.");
                } catch (err: any) {
                    toast.error("Silme hatası: " + (err.response?.data?.detail || err.message));
                }
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
            }
        });
    };

    const startEditUser = (u: User) => {
        setEditingUser(u);
        setNewUser({ username: u.username, password: "", role: u.role });
    };

    const cancelEditUser = () => {
        setEditingUser(null);
        setNewUser({ username: "", password: "", role: "viewer" });
    };

    if (!user?.is_superuser) {
        return (
            <div className="h-full flex items-center justify-center text-slate-400">
                <div className="text-center">
                    <ShieldCheck size={48} className="mx-auto mb-4 text-red-500" />
                    <h2 className="text-xl font-bold text-white">Yetkisiz Erişim</h2>
                    <p>Bu sayfayı görüntülemek için Süper Yönetici yetkisine sahip olmalısınız.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-8 h-full overflow-y-auto bg-slate-950 text-slate-200">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2">Proje Yönetimi</h1>
                    <p className="text-slate-400">Sistemdeki tüm kiracıları (tenant) yönetin.</p>
                </div>
                <button 
                    onClick={openCreateModal}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-lg flex items-center gap-2 shadow-lg transition-all"
                >
                    <Plus size={20} />
                    Yeni Proje
                </button>
            </div>

            {loading ? (
                <div className="text-center py-10">Yükleniyor...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {projects.map((proj) => (
                        <div key={proj.id} className={`bg-slate-900 border border-slate-800 rounded-xl p-6 hover:border-cyan-500/50 transition-all group relative ${!proj.is_active ? 'opacity-60 grayscale-[0.5]' : ''}`}>
                            <div className="flex justify-between items-start mb-4">
                                <div className={`p-3 rounded-lg transition-colors ${proj.is_active ? 'bg-cyan-900/20 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-white' : 'bg-slate-800 text-slate-500'}`}>
                                    <Building2 size={24} />
                                </div>
                                <div className="flex gap-2">
                                    <button 
                                        onClick={() => openEditModal(proj)}
                                        className="p-2 text-slate-500 hover:text-white bg-slate-800/50 rounded-lg" 
                                        title="Projeyi Düzenle"
                                    >
                                        <Edit size={18} />
                                    </button>
                                    <button 
                                        onClick={() => openUserModal(proj)}
                                        className="p-2 text-slate-500 hover:text-white bg-slate-800/50 rounded-lg" 
                                        title="Kullanıcı Yönetimi"
                                    >
                                        <Users size={18} />
                                    </button>
                                    <button 
                                        onClick={() => handleDeleteProject(proj.id, proj.is_active)}
                                        className={`p-2 bg-slate-800/50 rounded-lg transition-colors ${proj.is_active ? 'text-slate-500 hover:text-red-400' : 'text-green-600 hover:text-green-400'}`}
                                        title={proj.is_active ? "Projeyi Pasife Al" : "Projeyi Aktif Et"}
                                    >
                                        {proj.is_active ? <Trash2 size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            <h3 className="text-xl font-bold text-white mb-1 flex items-center gap-2">
                                {proj.name}
                                {!proj.is_active && <span className="text-xs bg-red-900/50 text-red-400 px-2 py-0.5 rounded border border-red-800">PASİF</span>}
                            </h3>
                            <p className="text-sm text-slate-400 mb-4 line-clamp-2 min-h-[40px]">{proj.description || "Açıklama yok."}</p>
                            
                            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-800 pt-4">
                                <span>ID: #{proj.id}</span>
                                <span className={`px-2 py-1 rounded ${proj.is_active ? 'bg-slate-800 text-slate-300' : 'bg-red-900/20 text-red-500'}`}>
                                    {proj.is_active ? 'Aktif' : 'Devre Dışı'}
                                </span>
                            </div>
                        </div>
                    ))}
                    
                    {/* Empty State / Add New Card */}
                    <div 
                        onClick={openCreateModal}
                        className="border-2 border-dashed border-slate-800 rounded-xl p-6 flex flex-col items-center justify-center text-slate-500 hover:border-cyan-500/50 hover:text-cyan-400 cursor-pointer transition-all min-h-[200px]"
                    >
                        <FolderPlus size={48} className="mb-4 opacity-50" />
                        <span className="font-medium">Yeni Proje Ekle</span>
                    </div>
                </div>
            )}

            {/* Project Create/Edit Modal */}
            {isProjectModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 w-full max-w-md shadow-2xl">
                        <h2 className="text-xl font-bold text-white mb-4">
                            {editingProject ? 'Projeyi Düzenle' : 'Yeni Proje Oluştur'}
                        </h2>
                        <form onSubmit={handleProjectSubmit}>
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Proje Adı</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={projectForm.name}
                                        onChange={e => setProjectForm({...projectForm, name: e.target.value})}
                                        className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-cyan-500 outline-none"
                                        placeholder="Örn: Merkez Ofis"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Açıklama</label>
                                    <textarea 
                                        rows={3}
                                        value={projectForm.description}
                                        onChange={e => setProjectForm({...projectForm, description: e.target.value})}
                                        className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-cyan-500 outline-none"
                                        placeholder="Proje hakkında kısa bilgi..."
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 mt-6">
                                <button 
                                    type="button"
                                    onClick={() => setIsProjectModalOpen(false)}
                                    className="px-4 py-2 text-slate-400 hover:text-white transition-colors"
                                >
                                    İptal
                                </button>
                                <button 
                                    type="submit"
                                    className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-lg shadow-lg"
                                >
                                    {editingProject ? 'Güncelle' : 'Oluştur'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* User Management Modal */}
            {isUserModalOpen && selectedProject && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[80vh]">
                        <div className="p-6 border-b border-slate-800 flex justify-between items-center">
                            <div>
                                <h2 className="text-xl font-bold text-white">Kullanıcı Yönetimi</h2>
                                <p className="text-sm text-slate-400">Proje: <span className="text-cyan-400">{selectedProject.name}</span></p>
                            </div>
                            <button onClick={() => setIsUserModalOpen(false)} className="text-slate-500 hover:text-white"><X size={24} /></button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-6">
                            {/* Add/Edit User Form */}
                            <div className={`p-4 rounded-lg border mb-6 ${editingUser ? 'bg-yellow-900/20 border-yellow-600/50' : 'bg-slate-950/50 border-slate-800'}`}>
                                <h3 className={`text-sm font-bold mb-3 flex items-center gap-2 ${editingUser ? 'text-yellow-400' : 'text-white'}`}>
                                    {editingUser ? <><UserCog size={16}/> Kullanıcı Düzenle: {editingUser.username}</> : <><UserPlus size={16} className="text-green-400"/> Yeni Kullanıcı Ekle</>}
                                </h3>
                                <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                                    <div>
                                        <label className="text-xs text-slate-500 block mb-1">Kullanıcı Adı</label>
                                        <input 
                                            type="text" required
                                            disabled={!!editingUser}
                                            value={newUser.username}
                                            onChange={e => setNewUser({...newUser, username: e.target.value})}
                                            className={`w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-white focus:border-cyan-500 outline-none ${editingUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-slate-500 block mb-1">{editingUser ? 'Yeni Şifre (Boşsa değişmez)' : 'Şifre'}</label>
                                        <input 
                                            type="password" 
                                            required={!editingUser}
                                            value={newUser.password}
                                            onChange={e => setNewUser({...newUser, password: e.target.value})}
                                            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-white focus:border-cyan-500 outline-none"
                                        />
                                    </div>
                                    <div className="flex gap-2">
                                        <div className="flex-1">
                                            <label className="text-xs text-slate-500 block mb-1">Rol</label>
                                            <select 
                                                value={newUser.role}
                                                onChange={e => setNewUser({...newUser, role: e.target.value})}
                                                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-white focus:border-cyan-500 outline-none"
                                            >
                                                <option value="viewer">Viewer</option>
                                                <option value="operator">Operator</option>
                                                <option value="admin">Admin</option>
                                            </select>
                                        </div>
                                        {editingUser ? (
                                            <div className="flex gap-1">
                                                <button type="button" onClick={cancelEditUser} className="bg-slate-700 hover:bg-slate-600 text-white px-3 py-1 rounded text-sm h-[30px] self-end">İptal</button>
                                                <button type="submit" className="bg-yellow-600 hover:bg-yellow-500 text-white px-3 py-1 rounded text-sm h-[30px] self-end">Güncelle</button>
                                            </div>
                                        ) : (
                                            <button type="submit" className="bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded text-sm h-[30px] self-end">Ekle</button>
                                        )}
                                    </div>
                                </form>
                            </div>

                            {/* User List */}
                            <h3 className="text-sm font-bold text-slate-400 mb-2 uppercase tracking-wider">Kayıtlı Kullanıcılar</h3>
                            <div className="space-y-2">
                                {projectUsers.length === 0 ? (
                                    <div className="text-center text-slate-500 py-4 italic">Bu projede henüz kullanıcı yok.</div>
                                ) : (
                                    projectUsers.map(u => (
                                        <div key={u.id} className="flex items-center justify-between bg-slate-800/50 p-3 rounded border border-slate-800 group hover:border-cyan-500/30 transition-all">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-slate-300 font-bold">
                                                    {u.username.charAt(0).toUpperCase()}
                                                </div>
                                                <div>
                                                    <div className="text-sm font-bold text-white flex items-center gap-2">
                                                        {u.username}
                                                        {u.is_superuser && <span className="text-[10px] bg-purple-900/50 text-purple-400 px-1 rounded border border-purple-800">SUPER</span>}
                                                    </div>
                                                    <div className="text-xs text-slate-500 capitalize">{u.role}</div>
                                                </div>
                                            </div>
                                            
                                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                    onClick={() => startEditUser(u)}
                                                    className="p-1.5 text-slate-400 hover:text-yellow-400 hover:bg-yellow-400/10 rounded"
                                                    title="Düzenle"
                                                >
                                                    <Edit size={16} />
                                                </button>
                                                {!u.is_superuser && (
                                                    <button 
                                                        onClick={() => handleDeleteUser(u.id)}
                                                        className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded"
                                                        title="Sil"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* Confirmation Modal */}
            {confirmModal.isOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 w-full max-w-sm shadow-2xl">
                        <h3 className={`text-xl font-bold mb-2 ${confirmModal.type === 'danger' ? 'text-red-500' : 'text-green-500'}`}>
                            {confirmModal.title}
                        </h3>
                        <p className="text-slate-300 mb-6">{confirmModal.message}</p>
                        <div className="flex justify-end gap-3">
                            <button 
                                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                                className="px-4 py-2 text-slate-400 hover:text-white transition-colors"
                            >
                                İptal
                            </button>
                            <button 
                                onClick={confirmModal.onConfirm!}
                                className={`px-4 py-2 rounded-lg shadow-lg text-white font-bold ${
                                    confirmModal.type === 'danger' ? 'bg-red-600 hover:bg-red-500' : 'bg-green-600 hover:bg-green-500'
                                }`}
                            >
                                {confirmModal.confirmText}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminProjects;
