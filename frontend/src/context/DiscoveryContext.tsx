import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import { useAuth } from './AuthContext';
import { DiscoveryContextType, DiscoveryStatusResponse, LogEntry, CredentialPayload, ScopePayload } from '../types/discovery';

const DiscoveryContext = createContext<DiscoveryContextType | undefined>(undefined);

export const useDiscovery = (): DiscoveryContextType => {
    const context = useContext(DiscoveryContext);
    if (context === undefined) {
        throw new Error('useDiscovery must be used within a DiscoveryProvider');
    }
    return context;
};

export const DiscoveryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { activeOrgId } = useAuth();

    const [isDiscovering, setIsDiscovering] = useState<boolean>(false);
    const [isScannerRunning, setIsScannerRunning] = useState<boolean>(false); // Scanner (Subnet) durumu
    const [discoveryStatus, setDiscoveryStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>("idle");
    const [unknownDevice, setUnknownDevice] = useState<string | null>(null);
    const [unknownDevicesList, setUnknownDevicesList] = useState<string[]>([]);
    const [logs, setLogs] = useState<LogEntry[]>([]);

    // Ref to track state inside setInterval
    const isDiscoveringRef = useRef<boolean>(isDiscovering);
    const unknownDeviceRef = useRef<string | null>(unknownDevice);

    useEffect(() => {
        isDiscoveringRef.current = isDiscovering;
    }, [isDiscovering]);

    useEffect(() => {
        unknownDeviceRef.current = unknownDevice;
    }, [unknownDevice]);

    const addLog = (msg: string, type: LogEntry['type'] = "info") => {
        setLogs(prev => [...prev, { msg, type, time: new Date().toLocaleTimeString() }]);
    };

    const checkStatus = async () => {
        try {
            const res = await axios.get<DiscoveryStatusResponse>(`${API_ENDPOINTS.DISCOVERY}/status`);
            const data = res.data;

            setUnknownDevicesList(data.unknown_devices || []);
            
            // Durum güncellemesi
            if (data && data.status === "running") {
                // Eğer yeni başladıysa ve biz fark etmediysek
                if (!isDiscoveringRef.current) {
                    setIsDiscovering(true);
                    addLog("Aktif keşif oturumu algılandı, izlemeye devam ediliyor...", "info");
                }
                setDiscoveryStatus("running");
                
                // Unknown device kontrolü
                if (data.unknown_devices && data.unknown_devices.length > 0) {
                    const newUnknown = data.unknown_devices[0];
                    // Sadece değiştiyse log bas, yoksa her 2 saniyede bir basar
                    if (newUnknown !== unknownDeviceRef.current) {
                        setUnknownDevice(newUnknown);
                        setDiscoveryStatus("paused"); // UI'da creds ekranını açması için
                        setIsDiscovering(false);
                        addLog(`Yeni cihaz bulundu: ${newUnknown}`, "warning");
                        addLog(`${newUnknown} için yetkilendirme gerekiyor`, "error");
                    }
                }
            } else if (data && data.status === "paused") {
                setDiscoveryStatus("paused");
                setIsDiscovering(false);
            } else if (data && data.status === "finished" && isDiscoveringRef.current) {
                setDiscoveryStatus("finished");
                setIsDiscovering(false);
                addLog("Keşif başarıyla tamamlandı.", "success");
            } else if (!data || !data.status || data.status === "idle") {
                if (isDiscoveringRef.current) {
                    setIsDiscovering(false);
                }
                setDiscoveryStatus("idle");
            }
        } catch (e) {
            console.error("Discovery status check failed:", e);
        }
    };

    // Polling Effect
    useEffect(() => {
        checkStatus(); // Mount anında kontrol
        const interval = setInterval(checkStatus, 2000);
        return () => clearInterval(interval);
    }, []); // Bağımlılıkları kaldırdık, interval sürekli resetlenmesin

    const startDiscovery = async (seedIp: string, creds?: CredentialPayload, scope?: ScopePayload) => {
        addLog(`Bağlantı başlatılıyor: ${seedIp}...`, "info");
        try {
            await axios.post(`${API_ENDPOINTS.DISCOVERY}/start`, { 
                seed_ip: seedIp,
                initial_cred: creds,
                ...(scope || { scan_scope: 'organization' }),
            });
            setIsDiscovering(true);
            setDiscoveryStatus("running");
            addLog("Derin tarama başlatıldı...", "info");
        } catch (e: any) {
            addLog(`Başlatma hatası: ${e.message}`, "error");
        }
    };

    const validateCredential = async (ip: string, password?: string, username?: string, connectionType: string = "SNMP"): Promise<boolean> => {
        addLog(`${ip} ile kimlik doğrulanıyor...`, "warning");
        try {
            const res = await axios.post(`${API_ENDPOINTS.DISCOVERY}/validate`, {
                target_ip: ip,
                version: 0,
                community: password || "public",
                username: username,
                auth_key: password,
                priv_key: password,
                connection_type: connectionType
            });

            if (res.data.status === "success") {
                addLog(`Erişim İzni Verildi! Sistem: ${res.data.sysName}`, "success");
                return true;
            } else {
                addLog("Erişim Reddedildi. Geçersiz kimlik bilgileri.", "error");
                return false;
            }
        } catch (e: any) {
            addLog(`Bağlantı Hatası: ${e.message}`, "error");
            return false;
        }
    };

    const resolveDevice = async (ip: string, password?: string, username?: string): Promise<boolean> => {
        try {
             const res = await axios.post(`${API_ENDPOINTS.DISCOVERY}/resolve`, {
                target_ip: ip,
                version: 0, 
                community: password || "public",
                username: username,
                auth_key: password,
                priv_key: password
            });
            addLog(`${ip} kimlik bilgileri kaydedildi. Devam ediliyor...`, "success");
            return true;
        } catch(e: any) {
            addLog(`Kaydetme hatası: ${e.message}`, "error");
            return false;
        }
    };

    const stopDiscovery = async () => {
        try {
            await axios.post(`${API_ENDPOINTS.DISCOVERY}/stop`);
            setDiscoveryStatus("paused");
            setIsDiscovering(false);
            addLog("Tarama kullanıcı tarafından durduruldu.", "warning");
        } catch(e) {
            console.error(e);
        }
    };

    const resumeDiscovery = async () => {
        try {
            await axios.post(`${API_ENDPOINTS.DISCOVERY}/resume`);
            setDiscoveryStatus("running");
            setIsDiscovering(true);
            addLog("Tarama kaldığı yerden devam ettiriliyor...", "info");
        } catch(e: any) {
            addLog("Tarama devam ettirilemedi: " + e.message, "error");
        }
    };

    // Proje değiştiğinde console state'ini temizle
    useEffect(() => {
        setIsDiscovering(false);
        setDiscoveryStatus("idle");
        setUnknownDevice(null);
        setUnknownDevicesList([]);
        setLogs([]);
    }, [activeOrgId]);

    const value: DiscoveryContextType = {
        isDiscovering,
        isScannerRunning,
        setIsScannerRunning,
        discoveryStatus,
        unknownDevice,
        unknownDevicesList,
        logs,
        addLog,
        startDiscovery,
        stopDiscovery,
        resumeDiscovery,
        validateCredential,
        resolveDevice,
        setDiscoveryStatus,
        setUnknownDevice // Topology'den manuel seçim için
    };

    return (
        <DiscoveryContext.Provider value={value}>
            {children}
        </DiscoveryContext.Provider>
    );
};

