import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Filter,
  Activity,
  Shield,
  Server,
  Cpu,
  Clock,
  FileText,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import axios from 'axios';
import { API_ENDPOINTS } from '../config';
import type { LogCategory, SeverityLevel, LogEvent, LogAnalysisResult } from '../types';

const ANALYSIS_DISMISS_KEY = 'netmapper.logAnalysis.dismissed.v1';

// Basit inline markdown (sadece **kalın** destekler)
const formatMarkdownInline = (text: string): React.ReactNode[] => {
  const nodes: React.ReactNode[] = [];
  const regex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    nodes.push(
      <strong key={nodes.length} className="font-semibold">
        {match[1]}
      </strong>,
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
};

const categoryMeta: Record<
  LogCategory,
  { label: string; icon: React.ReactNode; description: string }
> = {
  SYSLOG: {
    label: 'Syslog',
    icon: <Server size={14} />,
    description: 'STP, MAC, 802.1X ve donanım olayları',
  },
  SECURITY: {
    label: 'Güvenlik',
    icon: <Shield size={14} />,
    description: 'MAC Flooding, 802.1X, port-security ihlalleri',
  },
  PROTOCOL: {
    label: 'Ağ Protokolü',
    icon: <Activity size={14} />,
    description: 'STP / BPDU Guard, port up/down',
  },
  HARDWARE: {
    label: 'Donanım / Sistem',
    icon: <Cpu size={14} />,
    description: 'PSU, redundancy ve fiziksel arızalar',
  },
  SIEM: {
    label: 'SIEM / CEF',
    icon: <FileText size={14} />,
    description: 'Normalize edilmiş CEF formatlı loglar',
  },
};

const severityMeta: Record<
  SeverityLevel,
  { label: string; className: string }
> = {
  INFO: {
    label: 'Info',
    className:
      'bg-slate-800 text-slate-200 border border-slate-600',
  },
  WARNING: {
    label: 'Warning',
    className:
      'bg-amber-900/40 text-amber-200 border border-amber-600/70',
  },
  ERROR: {
    label: 'Error',
    className:
      'bg-red-900/40 text-red-200 border border-red-600/70',
  },
  CRITICAL: {
    label: 'Critical',
    className:
      'bg-rose-950/70 text-rose-200 border border-rose-600/80',
  },
};

const LogsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { deviceId: routeDeviceId } = useParams<{ deviceId?: string }>();

  const initialDeviceIp = searchParams.get('device_ip') || undefined;
  const initialDeviceId = searchParams.get('device_id') || routeDeviceId || undefined;
  const initialHostname = searchParams.get('hostname') || undefined;

  const [selectedCategories, setSelectedCategories] = useState<LogCategory[]>(
    ['SYSLOG', 'SECURITY', 'PROTOCOL', 'HARDWARE', 'SIEM'],
  );
  const [selectedSeverity, setSelectedSeverity] = useState<SeverityLevel | 'ALL'>('ALL');
  const [timeRange, setTimeRange] = useState<'5m' | '1h' | '24h' | 'custom'>('1h');
  const [deviceFilterIp, setDeviceFilterIp] = useState<string>(initialDeviceIp || '');
  const [deviceFilterHostname] = useState<string>(initialHostname || '');
  const [page] = useState<number>(0);
  const [pageSize] = useState<number>(50);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [selectedLog, setSelectedLog] = useState<LogEvent | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<'details' | 'analysis'>(
    'details',
  );
  const [analysisResult, setAnalysisResult] = useState<LogAnalysisResult | null>(
    null,
  );
  const [analysisLoading, setAnalysisLoading] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [, setAnalysisDismissed] = useState<boolean>(false);

  const [deviceIdFilter] = useState<number | undefined>(
    initialDeviceId ? parseInt(initialDeviceId, 10) : undefined,
  );
  const [reloadKey, setReloadKey] = useState<number>(0);
  const [hasTriggeredSSHCollect, setHasTriggeredSSHCollect] = useState<boolean>(false);

  useEffect(() => {
    if (initialDeviceIp || initialHostname || initialDeviceId) {
      setSelectedCategories(['SYSLOG', 'SECURITY', 'PROTOCOL', 'HARDWARE', 'SIEM']);
      setTimeRange('1h');
    }
  }, [initialDeviceIp, initialHostname, initialDeviceId]);

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const params: Record<string, any> = {
          limit: pageSize,
          offset: page * pageSize,
        };

        if (deviceIdFilter) params.device_id = deviceIdFilter;
        if (deviceFilterIp) params.device_ip = deviceFilterIp;

        if (selectedCategories.length > 0 && selectedCategories.length < 5) {
          // Şimdilik ilk kategoriyi gönder; backend çoklu desteğe geçerse diziye çevrilebilir
          params.category = selectedCategories[0];
        }

        if (selectedSeverity !== 'ALL') {
          params.severity = selectedSeverity;
        }

        const now = new Date();
        let from: Date | null = null;
        if (timeRange === '5m') {
          from = new Date(now.getTime() - 5 * 60 * 1000);
        } else if (timeRange === '1h') {
          from = new Date(now.getTime() - 60 * 60 * 1000);
        } else if (timeRange === '24h') {
          from = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        }

        if (from) {
          params.from = from.toISOString();
          params.to = now.toISOString();
        }

        const res = await axios.get<LogEvent[]>(API_ENDPOINTS.LOGS, {
          params,
        });
        setLogs(res.data || []);
        setSelectedLog((prev) =>
          prev && res.data?.some((l) => l.id === prev.id) ? prev : null,
        );
      } catch (e: any) {
        console.error('Loglar alınırken hata oluştu', e);
        setError(
          e?.response?.data?.detail ||
            'Loglar yüklenirken bir hata oluştu. Lütfen tekrar deneyin.',
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchLogs();
  }, [
    page,
    pageSize,
    deviceIdFilter,
    deviceFilterIp,
    selectedCategories,
    selectedSeverity,
    timeRange,
    reloadKey,
  ]);

  // Eğer Topoloji sayfasından belirli bir cihaza tıklanarak gelindiyse,
  // önce backend'de SSH üzerinden gerçek cihaz loglarını toplayalım,
  // ardından yukarıdaki efekt tekrar çalışıp güncel logları çeksin.
  useEffect(() => {
    const fromTopology = (location.state as any)?.fromTopology;
    if (!fromTopology) return;
    if (!deviceIdFilter) return;
    if (hasTriggeredSSHCollect) return;

    const collectSSHLogs = async () => {
      try {
        await axios.post(`${API_ENDPOINTS.LOGS}/collect/ssh`, {
          device_id: deviceIdFilter,
        });
      } catch (e) {
        console.error('SSH logları toplanırken hata oluştu', e);
      } finally {
        setHasTriggeredSSHCollect(true);
        // Koleksiyon tamamlandıktan sonra logları yeniden yükle
        setReloadKey((prev) => prev + 1);
      }
    };

    collectSSHLogs();
  }, [location.state, deviceIdFilter, hasTriggeredSSHCollect]);

  const activeDeviceLabel = useMemo(() => {
    if (deviceFilterHostname) {
      return `${deviceFilterHostname} (${deviceFilterIp || 'IP bilinmiyor'})`;
    }
    if (deviceFilterIp) {
      return deviceFilterIp;
    }
    return null;
  }, [deviceFilterHostname, deviceFilterIp]);

  const handleToggleCategory = (cat: LogCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleSeverityClick = (sev: SeverityLevel | 'ALL') => {
    setSelectedSeverity(sev);
  };

  const handleResetFilters = () => {
    setSelectedCategories(['SYSLOG', 'SECURITY', 'PROTOCOL', 'HARDWARE', 'SIEM']);
    setSelectedSeverity('ALL');
    setTimeRange('1h');
    if (!initialDeviceIp && !initialHostname) {
      setDeviceFilterIp('');
    }
    setError(null);
  };

  const handleNavigateBack = () => {
    if (location.state && (location.state as any).fromTopology) {
      navigate('/topology');
    } else {
      navigate(-1);
    }
  };

  // Sayfa ilk açıldığında backend'den son kaydedilen analiz sonucunu çek
  useEffect(() => {
    const fetchLatestAnalysis = async () => {
      try {
        if (typeof window !== 'undefined') {
          const dismissed =
            window.localStorage.getItem(ANALYSIS_DISMISS_KEY) === '1';
          if (dismissed) {
            setAnalysisDismissed(true);
            return;
          }
        }

        const res = await axios.get<LogAnalysisResult>(
          API_ENDPOINTS.LOGS_ANALYSIS_LATEST,
        );
        if (res.data) {
          setAnalysisResult(res.data);
          setActiveDetailTab('analysis');
        }
      } catch (e: any) {
        // 404: hiç analiz yapılmamış olabilir, bunu sessizce yut
        if (e?.response?.status !== 404) {
          console.error('Son log analizi alınırken hata oluştu', e);
        }
      }
    };

    void fetchLatestAnalysis();
  }, []);

  const buildAnalysisTimeRange = () => {
    const now = new Date();
    let from: Date | null = null;

    if (timeRange === '5m') {
      from = new Date(now.getTime() - 5 * 60 * 1000);
    } else if (timeRange === '1h') {
      from = new Date(now.getTime() - 60 * 60 * 1000);
    } else if (timeRange === '24h') {
      from = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    }

    if (!from) return { from_ts: undefined, to_ts: undefined };
    return {
      from_ts: from.toISOString(),
      to_ts: now.toISOString(),
    };
  };

  const handleRunAnalysis = async () => {
    try {
      setAnalysisLoading(true);
      setAnalysisError(null);

      const { from_ts, to_ts } = buildAnalysisTimeRange();

      const payload: any = {
        limit: 500,
      };

      if (deviceIdFilter) payload.device_id = deviceIdFilter;
      if (deviceFilterIp) payload.device_ip = deviceFilterIp;

      if (selectedCategories.length > 0 && selectedCategories.length < 5) {
        payload.categories = selectedCategories;
      }

      if (selectedSeverity !== 'ALL') {
        payload.severity = selectedSeverity;
      }

      if (from_ts && to_ts) {
        payload.from_ts = from_ts;
        payload.to_ts = to_ts;
      }

      const res = await axios.post<LogAnalysisResult>(
        API_ENDPOINTS.LOGS_ANALYZE_DB,
        payload,
      );
      setAnalysisResult(res.data);
      setActiveDetailTab('analysis');
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(ANALYSIS_DISMISS_KEY);
      }
      setAnalysisDismissed(false);
    } catch (e: any) {
      console.error('AI log analizi sırasında hata oluştu', e);
      setAnalysisError(
        e?.response?.data?.detail ||
          'AI analizi sırasında bir hata oluştu. Lütfen tekrar deneyin.',
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleUploadAnalysis = async (file: File) => {
    try {
      setAnalysisLoading(true);
      setAnalysisError(null);

      const formData = new FormData();
      formData.append('log_file', file);

      const res = await axios.post<LogAnalysisResult>(
        API_ENDPOINTS.LOGS_ANALYZE_UPLOAD,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        },
      );
      setAnalysisResult(res.data);
      setActiveDetailTab('analysis');
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(ANALYSIS_DISMISS_KEY);
      }
      setAnalysisDismissed(false);
    } catch (e: any) {
      console.error('Dosyadan AI log analizi sırasında hata oluştu', e);
      setAnalysisError(
        e?.response?.data?.detail ||
          'Dosya analizi sırasında bir hata oluştu. Lütfen tekrar deneyin.',
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (!selectedCategories.includes(log.category)) return false;
      if (selectedSeverity !== 'ALL' && log.severity !== selectedSeverity) {
        return false;
      }
      if (deviceFilterIp && log.device_ip && log.device_ip !== deviceFilterIp) {
        return false;
      }
      return true;
    });
  }, [logs, selectedCategories, selectedSeverity, deviceFilterIp]);

  return (
    <div className="h-full flex flex-col bg-slate-900 relative overflow-hidden">
      <div className="absolute top-4 left-4 right-4 z-10 flex justify-between items-center pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto">
          <button
            onClick={handleNavigateBack}
            className="px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white transition-colors text-sm"
          >
            Geri
          </button>
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold text-white drop-shadow-lg flex items-center gap-2">
              <FileText size={20} className="text-cyan-400" />
              Log Merkezi
            </h1>
            <p className="text-[11px] text-slate-400">
              Switch ve ağ cihazlarından gelen Syslog, Güvenlik ve SIEM kayıtları
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 text-xs text-slate-300">
          {activeDeviceLabel ? (
            <div className="px-3 py-1 rounded-full bg-slate-900/80 border border-cyan-700/70 text-cyan-200 font-mono flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>Seçili Cihaz: {activeDeviceLabel}</span>
            </div>
          ) : (
            <div className="px-3 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-slate-400 flex items-center gap-2">
              <AlertTriangle size={12} className="text-amber-400" />
              <span>Cihaz filtresi uygulanmamış – tüm loglar</span>
            </div>
          )}
          <div className="px-3 py-1 rounded-full bg-slate-900/80 border border-slate-700 text-slate-400 font-mono flex items-center gap-2">
            <Clock size={12} className="text-cyan-400" />
            <span>
              Zaman Aralığı:{' '}
              {timeRange === '5m'
                ? 'Son 5 dakika'
                : timeRange === '1h'
                ? 'Son 1 saat'
                : timeRange === '24h'
                ? 'Son 24 saat'
                : 'Özel'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 h-full pt-20 pb-4 px-4">
        <div className="w-full h-full rounded-2xl bg-slate-950/80 border border-slate-800/80 shadow-2xl overflow-hidden relative flex">
          <div className="w-80 border-r border-slate-800 bg-slate-900/80 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2 text-slate-200 text-sm">
                <Filter size={14} className="text-cyan-400" />
                <span className="font-semibold">Filtreler</span>
              </div>
              <button
                onClick={handleResetFilters}
                className="text-[11px] text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1"
              >
                <RefreshCw size={12} />
                Sıfırla
              </button>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Log Kategorileri
              </span>
              <div className="mt-2 flex flex-col gap-1.5">
                {(Object.keys(categoryMeta) as LogCategory[]).map((cat) => {
                  const meta = categoryMeta[cat];
                  const active = selectedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleToggleCategory(cat)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-[12px] flex flex-col gap-0.5 border transition-colors ${
                        active
                          ? 'bg-cyan-900/30 border-cyan-500/70 text-cyan-100'
                          : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span>{meta.icon}</span>
                        <span className="font-semibold">{meta.label}</span>
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {meta.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Şiddet (Severity)
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(['ALL', 'INFO', 'WARNING', 'ERROR', 'CRITICAL'] as const).map(
                  (sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => handleSeverityClick(sev)}
                      className={`px-2.5 py-1 rounded-full text-[11px] border ${
                        selectedSeverity === sev
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      {sev === 'ALL' ? 'Tümü' : severityMeta[sev].label}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="pt-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Zaman Aralığı
              </span>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {(['5m', '1h', '24h', 'custom'] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setTimeRange(range)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] border ${
                      timeRange === range
                        ? 'bg-slate-800 border-cyan-500 text-cyan-200'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {range === '5m'
                      ? 'Son 5 dk'
                      : range === '1h'
                      ? 'Son 1 saat'
                      : range === '24h'
                      ? 'Son 24 saat'
                      : 'Özel'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Cihaz Filtresi
              </span>
              <div className="mt-2 space-y-2">
                <input
                  type="text"
                  value={deviceFilterIp}
                  onChange={(e) => setDeviceFilterIp(e.target.value)}
                  placeholder="IP adresi (örn. 10.0.0.1)"
                  className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[12px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                />
                {initialHostname && (
                  <p className="text-[10px] text-slate-500">
                    Topolojiden seçildi: <span className="text-slate-300">{initialHostname}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex-1 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/70">
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 font-mono">
                  Sayfa: {page + 1}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 font-mono">
                  Kayıt / Sayfa: {pageSize}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 font-mono">
                  Eşleşen Log: {filteredLogs.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isLoading && (
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Activity size={12} className="animate-spin text-cyan-400" />
                    Loglar yükleniyor...
                  </span>
                )}
              </div>
            </div>

            {error && (
              <div className="mx-4 mt-3 mb-1 px-3 py-2 rounded-lg bg-red-900/20 border border-red-700 text-[12px] text-red-100">
                {error}
              </div>
            )}

            <div className="flex-1 grid grid-cols-3 gap-0 min-h-0">
              <div className="col-span-2 border-r border-slate-800 flex flex-col">
                <div className="flex-1 overflow-y-auto text-xs font-mono text-slate-200">
                  {filteredLogs.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-500">
                      <FileText size={32} className="mb-2 opacity-40" />
                      <p className="text-sm font-medium">
                        Gösterilecek log bulunamadı
                      </p>
                      <p className="text-[11px] mt-1">
                        Farklı bir zaman aralığı veya kategori seçmeyi deneyin.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-separate border-spacing-0">
                      <thead className="sticky top-0 bg-slate-900 z-10 text-[11px] text-slate-400">
                        <tr>
                          <th className="px-3 py-2 border-b border-slate-700 w-32">
                            Zaman
                          </th>
                          <th className="px-3 py-2 border-b border-slate-700 w-24">
                            Cihaz
                          </th>
                          <th className="px-3 py-2 border-b border-slate-700 w-28">
                            Kategori
                          </th>
                          <th className="px-3 py-2 border-b border-slate-700 w-24">
                            Severity
                          </th>
                          <th className="px-3 py-2 border-b border-slate-700">
                            Mesaj
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLogs.map((log) => {
                          const sevMeta = severityMeta[log.severity];
                          const catMeta = categoryMeta[log.category];
                          const isSelected = selectedLog?.id === log.id;
                          return (
                            <tr
                              key={log.id}
                              className={`cursor-pointer hover:bg-slate-800/60 ${
                                isSelected ? 'bg-slate-800/80' : ''
                              }`}
                              onClick={() => setSelectedLog(log)}
                            >
                              <td className="px-3 py-1.5 border-b border-slate-800 text-slate-400 whitespace-nowrap">
                                {log.timestamp}
                              </td>
                              <td className="px-3 py-1.5 border-b border-slate-800 whitespace-nowrap">
                                <span className="text-slate-200">
                                  {log.hostname || log.device_ip || '-'}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 border-b border-slate-800 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-200">
                                  {catMeta.icon}
                                  {catMeta.label}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 border-b border-slate-800 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] ${sevMeta.className}`}
                                >
                                  {sevMeta.label}
                                </span>
                              </td>
                              <td className="px-3 py-1.5 border-b border-slate-800">
                                <span className="line-clamp-2 text-slate-200">
                                  {log.message}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <div className="col-span-1 flex flex-col">
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
                  <div className="flex items_center gap-2 text-[11px] text-slate-300">
                    <FileText size={13} className="text-cyan-400" />
                    <span>Sağ Panel</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setActiveDetailTab('details')}
                      className={`px-2 py-1 rounded-full border text-xs ${
                        activeDetailTab === 'details'
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      Detay
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDetailTab('analysis')}
                      className={`px-2 py-1 rounded-full border text-xs ${
                        activeDetailTab === 'analysis'
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      AI Analiz
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-4 text-xs text-slate-200 font-mono bg-slate-950/60">
                  {activeDetailTab === 'details' ? (
                    !selectedLog ? (
                      <p className="text-slate-500 text-[11px]">
                        Detay görmek için bir log satırına tıklayın.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <div className="space-y-1">
                          <div className="text-[11px] text-slate-500 uppercase tracking-wider">
                            Genel Bilgiler
                          </div>
                          <div className="bg-slate-900/70 rounded-lg border border-slate-800 p-2">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Zaman</span>
                              <span className="text-slate-200">
                                {selectedLog.timestamp}
                              </span>
                            </div>
                            {selectedLog.device_ip && (
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-400">IP</span>
                                <span className="text-slate-200">
                                  {selectedLog.device_ip}
                                </span>
                              </div>
                            )}
                            {selectedLog.hostname && (
                              <div className="flex justify-between gap-2">
                                <span className="text-slate-400">Hostname</span>
                                <span className="text-slate-200">
                                  {selectedLog.hostname}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Kategori</span>
                              <span className="text-slate-200">
                                {categoryMeta[selectedLog.category].label}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">Severity</span>
                              <span className="text-slate-200">
                                {severityMeta[selectedLog.severity].label}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] text-slate-500 uppercase tracking-wider">
                            Mesaj
                          </div>
                          <div className="bg-slate-900/70 rounded-lg border border-slate-800 p-2">
                            <pre className="whitespace-pre-wrap break-words leading-relaxed">
                              {selectedLog.message}
                            </pre>
                          </div>
                        </div>

                        {selectedLog.cef && (
                          <div className="space-y-1">
                            <div className="text-[11px] text-slate-500 uppercase tracking-wider">
                              CEF (SIEM)
                            </div>
                            <div className="bg-slate-900/70 rounded-lg border border-slate-800 p-2">
                              <pre className="whitespace-pre-wrap break-words leading-relaxed text-[11px] text-cyan-100">
                                {selectedLog.cef}
                              </pre>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="h-full flex flex-col text-[11px] leading-relaxed">
                      {/* Başlık + aksiyon butonları (scroll dışı, sabit) */}
                      <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-slate-300 font-semibold uppercase tracking-wider">
                            AI Log Analizi
                          </span>
                          {analysisResult?.created_at && (
                            <span className="text-[10px] text-slate-500">
                              Son analiz:{' '}
                              {new Date(analysisResult.created_at).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {analysisResult && (
                            <button
                              type="button"
                              onClick={() => {
                                setAnalysisResult(null);
                                setAnalysisError(null);
                                setAnalysisDismissed(true);
                                if (typeof window !== 'undefined') {
                                  window.localStorage.setItem(ANALYSIS_DISMISS_KEY, '1');
                                }
                              }}
                              className="px-2 py-1 rounded-lg border border-slate-600 text-[10px] text-slate-300 hover:bg-slate-800"
                            >
                              Analizi temizle
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleRunAnalysis}
                            disabled={analysisLoading}
                            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-[11px] font-semibold border border-cyan-400 flex items-center gap-1"
                          >
                            {analysisLoading ? (
                              <Activity size={12} className="animate-spin" />
                            ) : (
                              <Activity size={12} />
                            )}
                            Mevcut filtre ile analiz et
                          </button>
                        </div>
                      </div>

                      {/* Scroll edilebilen içerik (uzun analizlerde taşmayı engelle) */}
                      <div className="flex-1 max-h-[70vh] overflow-y-auto overflow-x-hidden pr-1 space-y-3">
                        {/* Özet & skor kartı */}
                        <div className="rounded-xl border border-cyan-900/60 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 px-3 py-3 shadow-inner space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-[11px] font-semibold text-cyan-200">
                                Özet ve Sağlık Skoru
                              </span>
                              {!analysisResult ? (
                                <span className="text-[10px] text-slate-500">
                                  Henüz analiz yok. Mevcut filtre ile genel sağlık durumunu
                                  görmek için yukarıdaki butona tıklayın.
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">
                                  Toplam kayıt{' '}
                                  {analysisResult.feedback.overview.total_entries} • Hata{' '}
                                  {analysisResult.feedback.overview.error_count} • Uyarı{' '}
                                  {analysisResult.feedback.overview.warning_count}
                                </span>
                              )}
                            </div>

                            {analysisResult && (
                              <div className="flex flex-col items-end gap-0.5">
                                <span
                                  className={`px-3 py-1 rounded-full text-[10px] font-mono font-semibold border shadow-sm ${
                                    analysisResult.feedback.health_score >= 80
                                      ? 'bg-emerald-900/70 text-emerald-100 border-emerald-400/80'
                                      : analysisResult.feedback.health_score >= 50
                                      ? 'bg-amber-900/70 text-amber-100 border-amber-400/80'
                                      : 'bg-red-900/70 text-red-100 border-red-400/80'
                                  }`}
                                >
                                  Skor: {analysisResult.feedback.health_score}/100
                                </span>
                                <span className="text-[9px] text-slate-500 uppercase tracking-wide">
                                  Genel Sağlık
                                </span>
                              </div>
                            )}
                          </div>

                          {analysisResult && (
                            <p className="text-[10px] text-slate-200 whitespace-pre-line">
                              {formatMarkdownInline(
                                analysisResult.feedback.overview.summary,
                              )}
                            </p>
                          )}

                          {analysisResult && (
                            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                              <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1.5 flex flex-col gap-0.5">
                                <span className="text-slate-400">INFO</span>
                                <span className="text-slate-100 font-mono text-xs">
                                  {analysisResult.feedback.overview.info_count}
                                </span>
                              </div>
                              <div className="rounded-lg bg-slate-950/70 border border-amber-700/70 px-2 py-1.5 flex flex-col gap-0.5">
                                <span className="text-amber-300">WARNING</span>
                                <span className="text-amber-100 font-mono text-xs">
                                  {analysisResult.feedback.overview.warning_count}
                                </span>
                              </div>
                              <div className="rounded-lg bg-slate-950/70 border border-red-700/70 px-2 py-1.5 flex flex-col gap-0.5">
                                <span className="text-red-300">ERROR/CRITICAL</span>
                                <span className="text-red-100 font-mono text-xs">
                                  {analysisResult.feedback.overview.error_count}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        {analysisError && (
                          <div className="px-2 py-1.5 rounded-lg bg-red-900/40 border border-red-700 text-red-100 text-[10px]">
                            {analysisError}
                          </div>
                        )}

                        {/* Kritik Sorunlar ve Uyarılar */}
                        {analysisResult && (
                          <div className="grid grid-cols-1 gap-2">
                            <div className="rounded-xl border border-red-900/60 bg-slate-900/70 px-3 py-2 space-y-1">
                              <div className="flex items-center justify_between gap-2">
                                <span className="text-[11px] font-semibold text-red-200">
                                  Kritik Sorunlar
                                </span>
                                <span className="text-[10px] text-red-300 font-mono">
                                  {analysisResult.feedback.critical_issues.length} kategori
                                </span>
                              </div>
                              {analysisResult.feedback.critical_issues.length === 0 ? (
                                <p className="text-slate-500 text-[10px]">
                                  AI analizi kritik seviye bir sorun tespit etmedi.
                                </p>
                              ) : (
                                <ul className="space-y-1.5 text-[10px] text-slate-100">
                                  {analysisResult.feedback.critical_issues
                                    .slice(0, 3)
                                    .map((issue, idx) => (
                                      <li
                                        key={idx}
                                        className="rounded-lg bg-slate-950/70 border border-red-800/60 px-2 py-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-0.5">
                                          <span className="font-semibold">
                                            {issue.category}
                                          </span>
                                          <span className="text-[10px] text-red-200 font-mono">
                                            {issue.count} kayıt
                                          </span>
                                        </div>
                                      {issue.description?.[0] && (
                                        <p className="text-[10px] text-slate-200 whitespace-pre-line">
                                          {formatMarkdownInline(issue.description[0])}
                                        </p>
                                      )}
                                      </li>
                                    ))}
                                </ul>
                              )}
                            </div>

                            <div className="rounded-xl border border-amber-900/60 bg-slate-900/70 px-3 py-2 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-amber-200">
                                  Uyarılar
                                </span>
                                <span className="text-[10px] text-amber-300 font-mono">
                                  {analysisResult.feedback.warnings.length} kategori
                                </span>
                              </div>
                              {analysisResult.feedback.warnings.length === 0 ? (
                                <p className="text-slate-500 text-[10px]">
                                  Belirgin bir uyarı tespit edilmedi veya önem derecesi düşük.
                                </p>
                              ) : (
                                <ul className="space-y-1.5 text-[10px] text-slate-100">
                                  {analysisResult.feedback.warnings
                                    .slice(0, 3)
                                    .map((warn, idx) => (
                                      <li
                                        key={idx}
                                        className="rounded-lg bg-slate-950/70 border border-amber-800/60 px-2 py-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-2 mb-0.5">
                                          <span className="font-semibold">
                                            {warn.category}
                                          </span>
                                          <span className="text-[10px] text-amber-200 font-mono">
                                            {warn.count} kayıt
                                          </span>
                                        </div>
                                      {warn.description?.[0] && (
                                        <p className="text-[10px] text-slate-200 whitespace-pre-line">
                                          {formatMarkdownInline(warn.description[0])}
                                        </p>
                                      )}
                                      </li>
                                    ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Öneriler */}
                        {analysisResult?.feedback.recommendations.length ? (
                          <div className="rounded-xl border border-cyan-900/60 bg-slate-900/70 px-3 py-2 space-y-1">
                            <div className="flex items-center justify_between gap-2">
                              <span className="text-[11px] font-semibold text-cyan-200">
                                Öneriler
                              </span>
                              <span className="text-[10px] text-cyan-300 font-mono">
                                {analysisResult.feedback.recommendations.length} madde
                              </span>
                            </div>
                            <ol className="list-decimal list-inside space-y-1 text-[10px] text-slate-200">
                              {analysisResult.feedback.recommendations
                                .slice(0, 7)
                                .map((rec, idx) => (
                                  <li key={idx}>{formatMarkdownInline(rec)}</li>
                                ))}
                            </ol>
                          </div>
                        ) : null}

                        {/* Ham çıktı */}
                        {analysisResult?.feedback.raw_analysis && (
                          <details className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-[10px] text-slate-300">
                            <summary className="cursor-pointer text-slate-400 font-semibold">
                              AI ham çıktıyı göster
                            </summary>
                            <pre className="mt-2 whitespace-pre-wrap break-words leading-relaxed max-h-60 overflow-y-auto">
                              {analysisResult.feedback.raw_analysis}
                            </pre>
                          </details>
                        )}

                        {/* Dosyadan Analiz */}
                        <div className="mt-2 border-t border-slate-800 pt-2 space-y-2">
                          <div className="text-slate-400 font-semibold">Dosyadan Analiz</div>
                          <p className="text-slate-500 text-[10px]">
                            Harici bir cihazdan aldığınız .log veya .txt dosyasını buradan
                            yükleyerek, proje dışı loglar için de AI analizi alabilirsiniz.
                          </p>
                          <input
                            type="file"
                            accept=".log,.txt"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                void handleUploadAnalysis(file);
                              }
                            }}
                            className="block w-full text-[10px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-[10px] file:font-semibold file:bg-cyan-600 file:text-white hover:file:bg-cyan-500 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LogsPage;


