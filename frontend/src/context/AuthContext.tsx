import React, { createContext, useState, useEffect, useContext, useLayoutEffect, useRef, ReactNode } from 'react';
import axios, { InternalAxiosRequestConfig, AxiosError } from 'axios';
import API_BASE_URL, { API_ENDPOINTS } from '../config';
import { User, Organization, Site, AuthContextType } from '../types';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    
    const getStoredId = (key: string): number | null => {
        const stored = localStorage.getItem(key);
        if (stored && stored !== 'null' && stored !== 'undefined') {
            const n = parseInt(stored, 10);
            return Number.isNaN(n) ? null : n;
        }
        return null;
    };

    const [activeOrgId, setActiveOrgId] = useState<number | null>(() => getStoredId('activeOrgId'));
    const [organizations, setOrganizations] = useState<Organization[]>([]);
    const [sites, setSites] = useState<Site[]>([]);
    const [activeSiteId, setActiveSiteId] = useState<number | null>(() => getStoredId('activeSiteId'));
    
    const activeOrgIdRef = useRef<number | null>(activeOrgId);
    const userRef = useRef<User | null>(user);
    const lastActivityRef = useRef<number>(Date.now());

    useEffect(() => {
        activeOrgIdRef.current = activeOrgId;
    }, [activeOrgId]);

    useEffect(() => {
        userRef.current = user;
    }, [user]);

    useEffect(() => {
        const updateActivity = () => {
            lastActivityRef.current = Date.now();
        };

        window.addEventListener('mousemove', updateActivity);
        window.addEventListener('keydown', updateActivity);
        window.addEventListener('click', updateActivity);

        return () => {
            window.removeEventListener('mousemove', updateActivity);
            window.removeEventListener('keydown', updateActivity);
            window.removeEventListener('click', updateActivity);
        };
    }, []);

    useLayoutEffect(() => {
        const interceptor = axios.interceptors.request.use(
            (config: InternalAxiosRequestConfig) => {
                const token = localStorage.getItem('token');
                if (token) {
                    config.headers.Authorization = `Bearer ${token}`;
                }
                
                const currentOid = activeOrgIdRef.current;
                const currentUser = userRef.current;

                if (currentOid !== null) {
                    config.headers['X-Organization-Id'] = currentOid.toString();
                } else if (currentUser && currentUser.organization_id) {
                    config.headers['X-Organization-Id'] = currentUser.organization_id.toString();
                }

                return config;
            },
            (error: AxiosError) => Promise.reject(error)
        );

        const responseInterceptor = axios.interceptors.response.use(
            response => response,
            (error: AxiosError) => {
                if (error.response && error.response.status === 401) {
                    console.warn("Session expired or invalid token. Logging out...");
                    localStorage.removeItem('token');
                    localStorage.removeItem('activeOrgId');
                    localStorage.removeItem('activeSiteId');
                    setUser(null);
                }
                return Promise.reject(error);
            }
        );

        return () => {
            axios.interceptors.request.eject(interceptor);
            axios.interceptors.response.eject(responseInterceptor);
        };
    }, []);

    useEffect(() => {
        const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
        const IDLE_THRESHOLD_MS = 10 * 60 * 1000;

        const intervalId = setInterval(async () => {
            const token = localStorage.getItem('token');
            const currentUser = userRef.current;

            if (!token || !currentUser) return;

            const now = Date.now();
            if (document.hidden) return;
            if (now - lastActivityRef.current > IDLE_THRESHOLD_MS) return;

            try {
                const res = await axios.post(`${API_BASE_URL}/api/v1/auth/refresh`);
                const { access_token } = res.data || {};
                if (access_token) {
                    localStorage.setItem('token', access_token);
                }
            } catch (e: any) {
                console.warn("Token refresh failed:", e?.message || e);
            }
        }, REFRESH_INTERVAL_MS);

        return () => clearInterval(intervalId);
    }, []);

    const fetchOrganizations = async () => {
        try {
            const res = await axios.get<Organization[]>(`${API_ENDPOINTS.ORGANIZATIONS}`);
            setOrganizations(res.data);
        } catch (e) {
            console.error("Kurumlar yüklenemedi", e);
        }
    };

    const fetchSites = async (orgId?: number | null) => {
        const targetOrgId = orgId ?? activeOrgIdRef.current;
        if (!targetOrgId) {
            setSites([]);
            return;
        }
        try {
            const res = await axios.get<Site[]>(`${API_ENDPOINTS.AUTH}/organizations/${targetOrgId}/sites`);
            setSites(res.data);
        } catch (e) {
            console.error("Alanlar yüklenemedi", e);
            setSites([]);
        }
    };

    useEffect(() => {
        const checkAuth = async () => {
            const token = localStorage.getItem('token');
            if (token) {
                try {
                    const res = await axios.get<User>(`${API_BASE_URL}/api/v1/auth/users/me`);
                    setUser(res.data);
                    
                    if (res.data.organization_id) {
                        setActiveOrgId(res.data.organization_id);
                        activeOrgIdRef.current = res.data.organization_id;
                        localStorage.setItem('activeOrgId', res.data.organization_id.toString());
                        await fetchSites(res.data.organization_id);
                    } else if (res.data.is_superuser) {
                         await fetchOrganizations();
                         const savedOrgId = getStoredId('activeOrgId');
                         if (savedOrgId) {
                             await fetchSites(savedOrgId);
                         }
                    }
                } catch (error) {
                    console.error("Auth check failed:", error);
                    localStorage.removeItem('token');
                    localStorage.removeItem('activeOrgId');
                    localStorage.removeItem('activeSiteId');
                    setUser(null);
                }
            }
            setLoading(false);
        };
        checkAuth();
    }, []);

    const login = async (username: string, password: string): Promise<User> => {
        const formData = new FormData();
        formData.append('username', username);
        formData.append('password', password);

        const res = await axios.post<{ access_token: string }>(`${API_BASE_URL}/api/v1/auth/token`, formData);
        const { access_token } = res.data;
        
        localStorage.setItem('token', access_token);
        
        const userRes = await axios.get<User>(`${API_BASE_URL}/api/v1/auth/users/me`, {
            headers: { Authorization: `Bearer ${access_token}` }
        });
        
        setUser(userRes.data);
        
        if (userRes.data.organization_id) {
            setActiveOrgId(userRes.data.organization_id);
            localStorage.setItem('activeOrgId', userRes.data.organization_id.toString());
            fetchSites(userRes.data.organization_id);
        } else {
            localStorage.removeItem('activeOrgId');
            localStorage.removeItem('activeSiteId');
            setActiveOrgId(null);
            setActiveSiteId(null);
            setSites([]);
            if (userRes.data.is_superuser) {
                fetchOrganizations();
            }
        }
        
        return userRes.data;
    };

    const logout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('activeOrgId');
        localStorage.removeItem('activeSiteId');
        setUser(null);
        setActiveOrgId(null);
        setActiveSiteId(null);
        setSites([]);
    };

    const switchOrganization = (orgId: number | null) => {
        if (user?.is_superuser) {
            if (orgId) {
                setActiveOrgId(orgId);
                localStorage.setItem('activeOrgId', orgId.toString());
                setActiveSiteId(null);
                localStorage.removeItem('activeSiteId');
                fetchSites(orgId);
            } else {
                setActiveOrgId(null);
                localStorage.removeItem('activeOrgId');
                setActiveSiteId(null);
                localStorage.removeItem('activeSiteId');
                setSites([]);
            }
        }
    };

    const switchSite = (siteId: number | null) => {
        if (siteId) {
            setActiveSiteId(siteId);
            localStorage.setItem('activeSiteId', siteId.toString());
        } else {
            setActiveSiteId(null);
            localStorage.removeItem('activeSiteId');
        }
    };

    return (
        <AuthContext.Provider value={{ 
            user, 
            login, 
            logout, 
            loading, 
            organizations,
            activeOrgId, 
            switchOrganization, 
            refreshOrganizations: fetchOrganizations,
            sites,
            activeSiteId,
            switchSite,
            refreshSites: fetchSites,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
