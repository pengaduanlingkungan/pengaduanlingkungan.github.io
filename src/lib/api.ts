import type {
  AnalyticsSummary,
  BootstrapData,
  Report,
  User,
} from '../types.ts';

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export const api = {
  getBootstrap: () => request<BootstrapData>('/api/bootstrap'),

  setupStaff: (nip: string, password: string) =>
    request<{ token: string; user: User; needsSetup: boolean }>(
      '/api/auth/setup-staff',
      {
        method: 'POST',
        body: JSON.stringify({ nip, password }),
      }
    ),

  login: (nip: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ nip, password }),
    }),

  createReport: (payload: Record<string, unknown>, token?: string | null) =>
    request<{ report: Report }>(
      '/api/reports',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  trackReport: (ticketNumber: string) =>
    request<{ report: Report }>(
      `/api/reports/track/${encodeURIComponent(ticketNumber.trim())}`
    ),

  getReports: (token: string) =>
    request<{ reports: Report[]; officers: User[] }>('/api/reports', {}, token),

  adminAction: (
    reportId: string,
    payload: Record<string, unknown>,
    token: string
  ) =>
    request<{ report: Report }>(
      `/api/reports/${reportId}/admin`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  kabidAction: (
    reportId: string,
    payload: Record<string, unknown>,
    token: string
  ) =>
    request<{ report: Report }>(
      `/api/reports/${reportId}/kabid`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  petugasAction: (
    reportId: string,
    payload: Record<string, unknown>,
    token: string
  ) =>
    request<{ report: Report }>(
      `/api/reports/${reportId}/petugas`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  getAnalytics: (token: string, from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    return request<AnalyticsSummary>(
      `/api/analytics${qs ? `?${qs}` : ''}`,
      {},
      token
    );
  },

  getSuperAdminOverview: (token: string) =>
    request<any>('/api/superadmin/overview', {}, token),

  createUser: (payload: Record<string, unknown>, token: string) =>
    request<{ user: User }>(
      '/api/superadmin/users',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateUser: (
    userId: string,
    payload: Record<string, unknown>,
    token: string
  ) =>
    request<{ user: User }>(
      `/api/superadmin/users/${userId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  resetUserPassword: (userId: string, newPassword: string, token: string) =>
    request<{ success: boolean }>(
      `/api/superadmin/users/${userId}/reset-password`,
      { method: 'POST', body: JSON.stringify({ newPassword }) },
      token
    ),

  updateMasterData: (payload: Record<string, unknown>, token: string) =>
    request<any>(
      '/api/superadmin/master-data',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  updateSettings: (payload: Record<string, unknown>, token: string) =>
    request<any>(
      '/api/superadmin/settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  downloadBackup: (token: string) =>
    request<any>('/api/superadmin/backup', {}, token),

  restoreBackup: (payload: unknown, token: string) =>
    request<{ success: boolean }>(
      '/api/superadmin/restore',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
};
