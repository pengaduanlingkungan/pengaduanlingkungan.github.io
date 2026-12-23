import { useState } from 'react';
import { X, Lock, BadgeCheck, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { User } from '../types.ts';

interface AuthModalProps {
  isOpen: boolean;
  needsSetup: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: User, staffClaimedNow?: boolean) => void;
}

const ROLE_PRESETS = [
  { label: 'Admin / Operator', nip: '198804152014032001' },
  { label: 'Kabid Tata Lingkungan & Pencemaran', nip: '197809122005012002' },
  { label: 'Kabid Penaatan & Kapasitas LH', nip: '197911052006042003' },
  { label: 'Kabid Kebersihan & RTH', nip: '198002202007011004' },
  { label: 'Kabid Pengelolaan Persampahan', nip: '198106182008011005' },
  { label: 'Petugas Lapangan', nip: '199003102019031001' },
  { label: 'Kepala Dinas', nip: '197001101996031001' },
  { label: 'Super Admin (Khusus)', nip: '198501012010011999' },
];

export default function AuthModal({
  isOpen,
  needsSetup,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [nip, setNip] = useState('198804152014032001');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSetupStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.setupStaff(nip, password);
      onSuccess(res.token, res.user, true);
    } catch (err: any) {
      setError(err.message || 'Gagal mengaktifkan portal staf.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(nip, password);
      onSuccess(res.token, res.user, false);
    } catch (err: any) {
      setError(err.message || 'Gagal login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {needsSetup
                ? 'Aktivasi Awal Portal Staf DLHK'
                : 'Login Portal Staf DLHK'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Masuk menggunakan NIP &amp; kata sandi. Masyarakat melapor langsung tanpa akun.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={needsSetup ? handleSetupStaff : handleLogin}
            className="space-y-4"
          >
            {needsSetup && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Pengaturan Kata Sandi Pertama Kali
                </div>
                <p className="text-emerald-800 leading-relaxed">
                  Buat kata sandi utama minimal 6 karakter untuk mengaktifkan seluruh akun staf berdasarkan NIP (Operator, Kabid, Petugas Lapangan, Kepala Dinas, dan Super Admin).
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Pilih Peran Staf (Isi NIP Otomatis)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.nip}
                    type="button"
                    onClick={() => setNip(preset.nip)}
                    className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      nip.replace(/\s+/g, '') === preset.nip
                        ? 'bg-emerald-50 border-emerald-700 text-emerald-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="truncate">{preset.label}</div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      {preset.nip}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                NIP Staf
              </label>
              <div className="relative">
                <BadgeCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={nip}
                  onChange={(e) => setNip(e.target.value)}
                  placeholder="Masukkan 18 digit NIP..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {needsSetup ? 'Buat Kata Sandi Utama (Min. 6 Karakter)' : 'Kata Sandi'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? 'Memproses...'
                : needsSetup
                ? 'Aktifkan Portal Staf & Masuk'
                : 'Masuk Portal Staf'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
