const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5555";
const WS_BASE_URL =
    import.meta.env.VITE_WS_URL ||
    API_BASE_URL.replace("http://", "ws://").replace("https://", "wss://");

const API_PREFIX = "/api/v1";

export const API_ENDPOINTS = {
    DEVICES: `${API_BASE_URL}${API_PREFIX}/network/devices`,
    SCAN: `${API_BASE_URL}${API_PREFIX}/network/scan`,
    TOPOLOGY: `${API_BASE_URL}${API_PREFIX}/network/topology`,
    SPEEDTEST: `${API_BASE_URL}${API_PREFIX}/network/speedtest`,
    SETTINGS: `${API_BASE_URL}${API_PREFIX}/settings/`,
    DISCOVERY: `${API_BASE_URL}${API_PREFIX}/discovery`,
    LOGS: `${API_BASE_URL}${API_PREFIX}/logs/logs`,
    LOGS_ANALYZE_DB: `${API_BASE_URL}${API_PREFIX}/logs/logs/analyze`,
    LOGS_ANALYZE_UPLOAD: `${API_BASE_URL}${API_PREFIX}/logs/logs/analyze/upload`,
    LOGS_ANALYSIS_LATEST: `${API_BASE_URL}${API_PREFIX}/logs/logs/analysis/latest`,
    MONITORS: `${API_BASE_URL}${API_PREFIX}/monitor`,
    AUTH: `${API_BASE_URL}${API_PREFIX}/auth`,
    ORGANIZATIONS: `${API_BASE_URL}${API_PREFIX}/auth/organizations`,
    USERS: `${API_BASE_URL}${API_PREFIX}/auth/users`,
    TRAFFIC_WS: `${WS_BASE_URL}${API_PREFIX}/network/ws/traffic`,
    NOTIFICATIONS: `${API_BASE_URL}${API_PREFIX}/notifications/`,
    REPORTS: `${API_BASE_URL}${API_PREFIX}/reports`,
    SIMULATION: `${API_BASE_URL}${API_PREFIX}/simulation`,
};

export default API_BASE_URL;
