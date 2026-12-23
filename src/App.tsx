import { useCallback, useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import AuthModal from './components/AuthModal.tsx';
import PublicPortal, { type PublicSection } from './components/PublicPortal.tsx';
import AdminDashboard from './components/AdminDashboard.tsx';
import KabidDashboard from './components/KabidDashboard.tsx';
import PetugasMobileView from './components/PetugasMobileView.tsx';
import KadisDashboard from './components/KadisDashboard.tsx';
import SuperAdminDashboard from './components/SuperAdminDashboard.tsx';
import { api } from './lib/api.ts';
import { getRoleLabel } from './lib/format.ts';
import type { BootstrapData, Report, User } from './types.ts';

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Auth held strictly in React state memory
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Navigation state
  const [publicSection, setPublicSection] = useState<PublicSection>('home');
  const [workspaceMode, setWorkspaceMode] = useState<'public' | 'role'>('public');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Role-scoped data
  const [roleReports, setRoleReports] = useState<Report[]>([]);
  const [officers, setOfficers] = useState<User[]>([]);

  const fetchBootstrap = useCallback(async () => {
    try {
      const data = await api.getBootstrap();
      setBootstrap(data);
      setLoadError(null);
    } catch (err: any) {
      setLoadError(err.message || 'Gagal memuat data layanan DLHK.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchRoleReports = useCallback(async (activeToken: string) => {
    try {
      const res = await api.getReports(activeToken);
      setRoleReports(res.reports);
      setOfficers(res.officers);
    } catch {
      // ignore transient
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (token && currentUser) {
      fetchRoleReports(token);
    }
  }, [token, currentUser, fetchRoleReports]);

  const handleAuthSuccess = (
    newToken: string,
    user: User,
    staffClaimedNow?: boolean
  ) => {
    setToken(newToken);
    setCurrentUser(user);
    setAuthModalOpen(false);
    if (staffClaimedNow && bootstrap) {
      setBootstrap({ ...bootstrap, needsSetup: false });
    }
    setWorkspaceMode('role');
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setRoleReports([]);
    setWorkspaceMode('public');
    setPublicSection('home');
  };

  const handleUpdatedReport = (updated: Report) => {
    setRoleReports((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r))
    );
    fetchBootstrap();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-800 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Memuat Portal Pengaduan DLHK...</p>
        </div>
      </div>
    );
  }

  if (loadError || !bootstrap) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center space-y-3">
          <h1 className="text-lg font-bold text-slate-900">
            Koneksi Server Terganggu
          </h1>
          <p className="text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={fetchBootstrap}
            className="px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-medium cursor-pointer"
          >
            Coba Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  const isStaffLoggedIn =
    Boolean(currentUser) && currentUser?.role !== 'masyarakat';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('public');
              setPublicSection('home');
            }}
            className="text-lg font-display font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            DLHK Care
          </button>

          {/* Zone 2: 4–5 concise single-line nav links */}
          {workspaceMode === 'public' ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setPublicSection('home')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  publicSection === 'home' ? 'text-emerald-800 font-semibold' : ''
                }`}
              >
                Beranda
              </button>
              <button
                type="button"
                onClick={() => setPublicSection('submit')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  publicSection === 'submit'
                    ? 'text-emerald-800 font-semibold'
                    : ''
                }`}
              >
                Buat Pengaduan
              </button>
              <button
                type="button"
                onClick={() => setPublicSection('track')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  publicSection === 'track'
                    ? 'text-emerald-800 font-semibold'
                    : ''
                }`}
              >
                Cek Tiket
              </button>
              <button
                type="button"
                onClick={() => setPublicSection('map')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  publicSection === 'map' ? 'text-emerald-800 font-semibold' : ''
                }`}
              >
                Peta Publik
              </button>
              <button
                type="button"
                onClick={() => setPublicSection('faq')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  publicSection === 'faq'
                    ? 'text-emerald-800 font-semibold'
                    : ''
                }`}
              >
                FAQ & Kontak
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setWorkspaceMode('role')}
                className="text-emerald-800 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentUser ? getRoleLabel(currentUser.role) : 'Dasbor'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMode('public');
                  setPublicSection('home');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Portal Publik
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMode('public');
                  setPublicSection('map');
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Peta Laporan
              </button>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ganti Akun
              </button>
            </nav>
          )}

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-2">
                {isStaffLoggedIn && workspaceMode === 'public' ? (
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('role')}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buka Dasbor Staf
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Login Staf
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Menu"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {[
              { id: 'home', label: 'Beranda' },
              { id: 'submit', label: 'Buat Pengaduan' },
              { id: 'track', label: 'Cek Tiket' },
              { id: 'map', label: 'Peta Publik' },
              { id: 'faq', label: 'FAQ & Kontak' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setWorkspaceMode('public');
                  setPublicSection(item.id as PublicSection);
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {item.label}
              </button>
            ))}
            {isStaffLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMode('role');
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-emerald-800 bg-emerald-50"
              >
                Dasbor {getRoleLabel(currentUser!.role)}
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {workspaceMode === 'public' || !currentUser || !token ? (
          <PublicPortal
            section={publicSection}
            onNavigate={(sec) => setPublicSection(sec)}
            bootstrap={bootstrap}
            token={token}
            onReportSubmitted={() => {
              if (token) fetchRoleReports(token);
            }}
            onRefreshBootstrap={fetchBootstrap}
          />
        ) : currentUser.role === 'admin' ? (
          <AdminDashboard
            token={token}
            reports={roleReports}
            categories={bootstrap.categories}
            departments={bootstrap.departments}
            regions={bootstrap.regions}
            onUpdatedReport={handleUpdatedReport}
          />
        ) : currentUser.role === 'kabid' ? (
          <KabidDashboard
            token={token}
            currentUser={currentUser}
            reports={roleReports}
            officers={officers}
            departments={bootstrap.departments}
            onUpdatedReport={handleUpdatedReport}
          />
        ) : currentUser.role === 'petugas' ? (
          <PetugasMobileView
            token={token}
            currentUser={currentUser}
            reports={roleReports}
            onUpdatedReport={handleUpdatedReport}
          />
        ) : currentUser.role === 'kadis' ? (
          <KadisDashboard token={token} reports={roleReports} />
        ) : currentUser.role === 'super_admin' ? (
          <SuperAdminDashboard
            token={token}
            onDataChanged={() => {
              fetchBootstrap();
              fetchRoleReports(token);
            }}
          />
        ) : (
          <PublicPortal
            section={publicSection}
            onNavigate={(sec) => setPublicSection(sec)}
            bootstrap={bootstrap}
            token={token}
            onReportSubmitted={() => {
              if (token) fetchRoleReports(token);
            }}
            onRefreshBootstrap={fetchBootstrap}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div>
            &copy; {new Date().getFullYear()} {bootstrap.siteContent.agencyName} ·{' '}
            {bootstrap.siteContent.cityRegion}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('public');
                setPublicSection('faq');
              }}
              className="hover:text-slate-900 cursor-pointer"
            >
              FAQ & Kontak
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hover:text-slate-900 cursor-pointer"
            >
              {currentUser ? 'Ganti Akun Staf' : 'Portal Staf DLHK'}
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        needsSetup={bootstrap.needsSetup}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
