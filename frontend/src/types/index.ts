export interface Organization {
  id: number;
  name: string;
  description?: string;
  org_type?: string;
  contact_person?: string;
  contact_email?: string;
  contact_phone?: string;
  address?: string;
  is_active: boolean;
  created_at?: string;
}

export interface Site {
  id: number;
  organization_id: number;
  parent_site_id?: number;
  name: string;
  site_type: string;
  location?: string;
  description?: string;
  is_active: boolean;
  children?: Site[];
  segments?: Segment[];
}

export interface Segment {
  id: number;
  site_id: number;
  name: string;
  network_range?: string;
  vlan_id?: number;
  gateway_ip?: string;
  description?: string;
  is_active: boolean;
}

export interface User {
  id: number;
  username: string;
  email?: string;
  role: 'admin' | 'operator' | 'viewer';
  is_superuser: boolean;
  is_active: boolean;
  organization_id?: number;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  organizations: Organization[];
  activeOrgId: number | null;
  switchOrganization: (orgId: number | null) => void;
  refreshOrganizations: () => Promise<void>;
  sites: Site[];
  activeSiteId: number | null;
  switchSite: (siteId: number | null) => void;
  refreshSites: () => Promise<void>;
}

export type LogCategory = 'SYSLOG' | 'SECURITY' | 'PROTOCOL' | 'HARDWARE' | 'SIEM';

export type SeverityLevel = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export interface LogEvent {
  id: number;
  device_id?: number | null;
  device_ip?: string | null;
  hostname?: string | null;
  category: LogCategory;
  severity: SeverityLevel;
  message: string;
  raw?: string | null;
  details?: Record<string, unknown> | null;
  cef?: string | null;
  timestamp: string;
}

// ---- AI log analizi tipleri --------------------------------------------

export interface LogAnalysisTimeSpan {
  start: string;
  end: string;
  duration_days: number;
}

export interface LogAnalysisStatistics {
  total_entries: number;
  by_level: Record<string, number>;
  by_category: Record<string, number>;
  time_span: LogAnalysisTimeSpan | null;
}

export interface LogEntryPreview {
  timestamp: string;
  switch_name: string;
  level: string;
  category: string;
  message: string;
  raw_line: string;
}

export interface LogAnalysisIssueGroup {
  category: string;
  count: number;
  description: string[];
  entries: LogEntryPreview[];
}

export interface LogAnalysisOverview {
  summary: string;
  total_entries: number;
  error_count: number;
  warning_count: number;
  info_count: number;
  time_span: LogAnalysisTimeSpan | null;
}

export interface LogAnalysisFeedback {
  overview: LogAnalysisOverview;
  critical_issues: LogAnalysisIssueGroup[];
  warnings: LogAnalysisIssueGroup[];
  statistics: LogAnalysisStatistics;
  trends: string;
  recommendations: string[];
  health_score: number;
  raw_analysis?: string;
}

export interface LogAnalysisAISection {
  raw_response: string;
  summary: string;
  critical_issues: string[];
  warnings: string[];
  trends: string;
  recommendations: string[];
  category_analysis: Record<string, unknown>;
}

export interface LogAnalysisResult {
  id: number;
  created_at: string;
  statistics: LogAnalysisStatistics;
  analysis: LogAnalysisAISection;
  feedback: LogAnalysisFeedback;
}
