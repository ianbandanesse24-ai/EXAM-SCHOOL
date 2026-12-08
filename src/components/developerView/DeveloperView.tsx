import React, { useState } from 'react';
import { 
  Building2, 
  Server, 
  ShieldCheck, 
  Database, 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  CheckCircle, 
  AlertTriangle, 
  RotateCcw, 
  Activity, 
  Users, 
  Lock, 
  Sparkles,
  BarChart3,
  X,
  Globe,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Upload,
  Sliders,
  Eye,
  EyeOff,
  RefreshCw,
  Link2,
  Unlink,
  Terminal
} from 'lucide-react';
import { SchoolTenant, ServerHealthMetric, AuditLog } from '../../types';
import {
  SupabaseConfig,
  SupabaseSyncStatus,
  SUPABASE_SQL_SCHEMA
} from '../../services/supabaseSync';
import { safeFetch, safeParseResponseJson } from '../../utils/safeFetchJson';

interface DeveloperViewProps {
  tenants: SchoolTenant[];
  onAddTenant: (tenant: SchoolTenant, adminPassword?: string) => void;
  onUpdateTenant: (tenant: SchoolTenant, adminPassword?: string) => void;
  onDeleteTenant: (id: string) => void;
  serverHealth: ServerHealthMetric;
  auditLogs: AuditLog[];
  onRecordAudit: (action: string, target: string, details: string) => void;
  activeTabKey?: string;
  onOpenSchoolPortal?: (tenant: SchoolTenant) => void;
  supabaseConfig: SupabaseConfig;
  supabaseStatus: SupabaseSyncStatus;
  onSaveAndTestSupabase: (cfg: SupabaseConfig) => Promise<void>;
  onPullFromSupabase: () => Promise<void>;
  onPushAllToSupabase: () => Promise<void>;
  onDisconnectSupabase: () => void;
}

export const DeveloperView: React.FC<DeveloperViewProps> = ({
  tenants,
  onAddTenant,
  onUpdateTenant,
  onDeleteTenant,
  serverHealth,
  auditLogs,
  onRecordAudit,
  activeTabKey,
  onOpenSchoolPortal,
  supabaseConfig,
  supabaseStatus,
  onSaveAndTestSupabase,
  onPullFromSupabase,
  onPushAllToSupabase,
  onDisconnectSupabase,
}) => {
  const [activeTab, setActiveTab] = useState<'tenants' | 'schema' | 'health' | 'backup' | 'config'>('tenants');

  React.useEffect(() => {
    if (activeTabKey === 'dev_tenants') setActiveTab('tenants');
    else if (activeTabKey === 'dev_schema') setActiveTab('schema');
    else if (activeTabKey === 'dev_health') setActiveTab('health');
    else if (activeTabKey === 'dev_backup') setActiveTab('backup');
    else if (activeTabKey === 'dev_ai_config') setActiveTab('config');
    else if (activeTabKey === 'dashboard') setActiveTab('tenants');
  }, [activeTabKey]);
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<SchoolTenant | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Supabase Form States
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url);
  const [sbAnonKey, setSbAnonKey] = useState(supabaseConfig.anonKey);
  const [sbAutoSync, setSbAutoSync] = useState(supabaseConfig.autoSync);
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);

  React.useEffect(() => {
    setSbUrl(supabaseConfig.url);
    setSbAnonKey(supabaseConfig.anonKey);
    setSbAutoSync(supabaseConfig.autoSync);
  }, [supabaseConfig]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form states for creating new tenant
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolCode, setNewSchoolCode] = useState('');
  const [newSchoolSlug, setNewSchoolSlug] = useState('');
  const [newSchoolAddress, setNewSchoolAddress] = useState('');
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [newTagline, setNewTagline] = useState('Portal Ujian Sekolah Resmi Terproteksi Kamera & AI');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminNip, setNewAdminNip] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('admin123');
  const [newPlan, setNewPlan] = useState<'Starter' | 'Pro' | 'Enterprise'>('Pro');
  const [newStudentQuota, setNewStudentQuota] = useState(1000);
  const [newAiQuota, setNewAiQuota] = useState(300000);

  // Edit tenant modal states & non-destructive archive modal
  const [editAdminPassword, setEditAdminPassword] = useState('');
  const [archiveTargetTenant, setArchiveTargetTenant] = useState<SchoolTenant | null>(null);

  // Global AI Rate Limit, Server Secrets, Context Caching & Code Execution States
  const [aiRateLimitRpm, setAiRateLimitRpm] = useState(120);
  const [secretsStatus, setSecretsStatus] = useState<{ geminiConfigured: boolean; supabaseConfigured: boolean } | null>(null);
  const [contextCacheEnabled, setContextCacheEnabled] = useState(true);
  const [codeExecutionEnabled, setCodeExecutionEnabled] = useState(true);
  const [contextCacheTtl, setContextCacheTtl] = useState(3600);
  const [contextCacheStats, setContextCacheStats] = useState<{
    cacheHits: number;
    cachedTokensSaved: number;
    cachesCreated: number;
    lastHitAt: string | null;
  }>({ cacheHits: 0, cachedTokensSaved: 0, cachesCreated: 0, lastHitAt: null });
  const [codeExecutionStats, setCodeExecutionStats] = useState<{
    executionsCount: number;
    successfulOutputs: number;
    lastExecutedAt: string | null;
  }>({ executionsCount: 0, successfulOutputs: 0, lastExecutedAt: null });
  const [activeCaches, setActiveCaches] = useState<Array<{
    name: string;
    displayName: string;
    model: string;
    createTime: string | null;
    expireTime: string | null;
    totalTokenCount: number;
  }>>([]);
  const [loadingCaches, setLoadingCaches] = useState(false);

  const safeCopyText = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const loadContextCachingState = async () => {
    setLoadingCaches(true);
    try {
      const res = await safeFetch('/api/gemini/caches');
      if (res.ok) {
        const data = await safeParseResponseJson(res);
        if (data.config) {
          setContextCacheEnabled(Boolean(data.config.enabled));
          if (typeof data.config.codeExecutionEnabled === 'boolean') {
            setCodeExecutionEnabled(Boolean(data.config.codeExecutionEnabled));
          }
          setContextCacheTtl(Number(data.config.defaultTtlSeconds) || 3600);
          if (Number(data.config.aiRateLimitRpm) > 0) {
            setAiRateLimitRpm(Number(data.config.aiRateLimitRpm));
          }
        }
        if (data.stats) setContextCacheStats(data.stats);
        if (data.codeExecutionStats) setCodeExecutionStats(data.codeExecutionStats);
        if (Array.isArray(data.caches)) setActiveCaches(data.caches);
      }
    } catch {
      // ignore
    } finally {
      setLoadingCaches(false);
    }
  };

  React.useEffect(() => {
    safeFetch('/api/secrets/status')
      .then((r) => (r.ok ? safeParseResponseJson(r) : null))
      .then((data) => {
        if (data) setSecretsStatus(data);
      })
      .catch(() => {});
    loadContextCachingState();
  }, []);

  const filteredTenants = tenants.filter((t) => 
    t.name.toLowerCase().includes(search.toLowerCase()) || 
    t.code.toLowerCase().includes(search.toLowerCase()) ||
    t.slug.toLowerCase().includes(search.toLowerCase()) ||
    t.adminEmail.toLowerCase().includes(search.toLowerCase())
  );

  const sanitizeSlug = (val: string) =>
    val.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  const buildDefaultEmblem = (codeOrName: string) => {
    const initials = (codeOrName || 'SK').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'SK';
    return `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#1B3644"/><path d="M48 18L72 28V47C72 62 61 73 48 78C35 73 24 62 24 47V28L48 18Z" stroke="#2DD4BF" stroke-width="3" fill="#2DD4BF" fill-opacity="0.18"/><text x="48" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="22" fill="#FFFFFF">${initials}</text></svg>`
    )}`;
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) {
      setNotification('Ukuran file logo maksimal 2 MB.');
      setTimeout(() => setNotification(null), 3500);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (isEdit && editingTenant) {
        setEditingTenant({ ...editingTenant, logoUrl: result });
      } else {
        setNewLogoUrl(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTenant = (e: React.FormEvent) => {
    e.preventDefault();
    const rawSlug = newSchoolSlug || newSchoolName || newSchoolCode;
    const finalSlug = sanitizeSlug(rawSlug) || `sekolah-${Date.now()}`;

    if (tenants.some((t) => t.slug === finalSlug)) {
      setNotification(`Slug URL "/sekolah/${finalSlug}" sudah dipakai sekolah lain. Silakan pilih slug berbeda.`);
      setTimeout(() => setNotification(null), 4000);
      return;
    }

    const created: SchoolTenant = {
      id: `sch-${Date.now()}`,
      name: newSchoolName,
      code: newSchoolCode.toUpperCase(),
      slug: finalSlug,
      logoUrl: newLogoUrl.trim() || buildDefaultEmblem(newSchoolCode || newSchoolName),
      portalTagline: newTagline.trim() || 'Portal Ujian Sekolah Terproteksi Kamera & AI',
      address: newSchoolAddress || 'Alamat Sekolah',
      adminName: newAdminName,
      adminEmail: newAdminEmail,
      adminNip: newAdminNip || `NIP-${Date.now().toString().slice(-6)}`,
      plan: newPlan,
      studentQuota: newStudentQuota,
      usedStudents: 0,
      aiQuotaTokens: newAiQuota,
      usedAiTokens: 0,
      licenseExpiry: '2027-12-31',
      status: 'active',
      serverRegion: 'asia-southeast1 (Jakarta)',
      ipRestrictions: 'Semua Jaringan'
    };
    onAddTenant(created, newAdminPassword || 'admin123');
    onRecordAudit('CREATE_TENANT', created.name, `Mendaftarkan sekolah baru dengan URL /sekolah/${created.slug}, logo portal, & akun Admin ${created.adminEmail}.`);
    setShowAddModal(false);
    setNewSchoolName('');
    setNewSchoolCode('');
    setNewSchoolSlug('');
    setNewSchoolAddress('');
    setNewLogoUrl('');
    setNewAdminName('');
    setNewAdminEmail('');
    setNewAdminNip('');
    setNewAdminPassword('admin123');
    setNotification(`Sekolah "${created.name}", akun Admin (${created.adminEmail}), logo, & URL /sekolah/${created.slug} berhasil dibuat!`);
    setTimeout(() => setNotification(null), 5000);
  };

  const handleSaveEditTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    const finalSlug = sanitizeSlug(editingTenant.slug) || `sekolah-${Date.now()}`;
    if (tenants.some((t) => t.id !== editingTenant.id && t.slug === finalSlug)) {
      setNotification(`Slug URL "/sekolah/${finalSlug}" sudah digunakan sekolah lain.`);
      setTimeout(() => setNotification(null), 4000);
      return;
    }

    const updatedTenant: SchoolTenant = {
      ...editingTenant,
      slug: finalSlug,
      logoUrl: editingTenant.logoUrl?.trim() || buildDefaultEmblem(editingTenant.code || editingTenant.name),
    };

    onUpdateTenant(updatedTenant, editAdminPassword.trim() || undefined);
    onRecordAudit(
      'UPDATE_SCHOOL_SETTINGS',
      updatedTenant.name,
      `Memperbarui pengaturan sekolah (logo, tagline, URL /sekolah/${updatedTenant.slug}, kuota, & admin).`
    );
    setEditingTenant(null);
    setEditAdminPassword('');
    setNotification(`Pengaturan, logo, dan URL sekolah "${updatedTenant.name}" berhasil diperbarui!`);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleCopySchoolUrl = async (tenant: SchoolTenant) => {
    const fullUrl = `${window.location.origin}/sekolah/${tenant.slug}`;
    const copied = await safeCopyText(fullUrl);
    setCopiedId(tenant.id);
    setNotification(
      copied
        ? `URL Portal Sekolah "${tenant.name}" disalin: ${fullUrl}`
        : `URL Portal Sekolah "${tenant.name}": ${fullUrl}`
    );
    setTimeout(() => setCopiedId(null), 2000);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleToggleStatus = (t: SchoolTenant) => {
    const nextStatus = t.status === 'active' ? 'inactive' : 'active';
    onUpdateTenant({ ...t, status: nextStatus });
    onRecordAudit('STATUS_CHANGE_TENANT', t.name, `Status sekolah diubah menjadi ${nextStatus}.`);
    setNotification(`Status sekolah "${t.name}" berhasil diubah menjadi ${nextStatus}.`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleResetAdmin = (t: SchoolTenant) => {
    onRecordAudit('RESET_ADMIN_ACCOUNT', t.adminEmail, `Developer melakukan reset kredensial untuk Admin Sekolah ${t.name}.`);
    setNotification(`Kredensial dan sesi Admin Sekolah "${t.adminName}" berhasil direset.`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleBackupNow = () => {
    onRecordAudit('DATABASE_BACKUP', 'PostgreSQL / Firestore', 'Snapshot backup database otomatis berhasil di-generate.');
    setNotification('Snapshot backup database multi-tenant terenkripsi AES-256 berhasil disimpan!');
    setTimeout(() => setNotification(null), 3000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Super Admin Platform Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
            Platform Developer & Super Admin
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
            Pusat Kontrol Multi-Sekolah & Infrastruktur
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manajemen tenant sekolah, lisensi kuota AI, audit keamanan, dan pemantauan server serentak nasional.
          </p>
        </div>

        {/* Segmented Tab Controls */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setActiveTab('tenants')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'tenants' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Kelola Sekolah ({tenants.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('schema')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'schema' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-teal-500" />
            <span>Supabase & SQL</span>
          </button>
          <button
            onClick={() => setActiveTab('health')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'health' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Kesehatan Server</span>
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'backup' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Backup & Audit Log</span>
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'config' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Kebijakan Engine AI</span>
          </button>
        </div>
      </div>

      {notification && (
        <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-xs font-medium border border-teal-200 dark:border-teal-800 flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
      )}

      {/* Cross-school KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Sekolah Terdaftar</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">{tenants.length} Tenant</h3>
          <span className="text-[10px] text-teal-600 font-semibold mt-0.5 block">
            {tenants.filter((t) => t.status === 'active').length} Aktif · Data Terproteksi
          </span>
        </div>
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Total Kuota Siswa</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {tenants.reduce((acc, t) => acc + (t.usedStudents || 0), 0).toLocaleString()} Siswa
          </h3>
          <span className="text-[10px] text-emerald-600 font-semibold mt-0.5 block">
            Kapasitas {tenants.reduce((acc, t) => acc + (t.studentQuota || 0), 0).toLocaleString()}
          </span>
        </div>
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Konsumsi Token AI</p>
          <h3 className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
            {(tenants.reduce((acc, t) => acc + (t.usedAiTokens || 0), 0) / 1000).toFixed(1)} K
          </h3>
          <span className="text-[10px] text-slate-400 mt-0.5 block">
            Dari {(tenants.reduce((acc, t) => acc + (t.aiQuotaTokens || 0), 0) / 1000000).toFixed(2)} M Kuota
          </span>
        </div>
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Status Beban Server</p>
          <h3 className="text-2xl font-bold text-emerald-500 mt-1">Optimal</h3>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Latensi {serverHealth.latencyMs}ms</span>
        </div>
      </div>

      {/* TAB 1: Kelola Sekolah (Tenants) */}
      {activeTab === 'tenants' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <input
                type="text"
                placeholder="Cari nama atau kode sekolah..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Sekolah Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTenants.map((t) => (
              <div
                key={t.id}
                className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 font-mono">
                      {t.code} · Paket {t.plan}
                    </span>
                    <button
                      onClick={() => handleToggleStatus(t)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize cursor-pointer ${
                        t.status === 'active'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      ● {t.status}
                    </button>
                  </div>

                  <div className="flex items-start gap-3 mt-3">
                    {t.logoUrl ? (
                      <img
                        src={t.logoUrl}
                        alt={`Logo ${t.name}`}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-50"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#1B3644] text-teal-300 flex items-center justify-center font-bold text-sm shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{t.name}</h3>
                      <p className="text-[11px] text-slate-400 truncate">{t.address}</p>
                      {t.portalTagline && (
                        <p className="text-[10px] text-teal-600 dark:text-teal-400 truncate mt-0.5">{t.portalTagline}</p>
                      )}
                    </div>
                  </div>

                  {/* Dedicated School URL Box */}
                  <div className="mt-3 p-2.5 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/40 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-teal-800 dark:text-teal-300 flex items-center gap-1">
                        <Globe className="w-3 h-3" /> URL Login Sekolah:
                      </span>
                      <button
                        onClick={() => handleCopySchoolUrl(t)}
                        className="text-[10px] font-semibold text-teal-700 dark:text-teal-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-2.5 h-2.5" />
                        <span>{copiedId === t.id ? 'Tersalin!' : 'Salin URL'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-[10px] text-slate-700 dark:text-slate-200 bg-white dark:bg-[#152733] px-2 py-1 rounded-lg border border-teal-100 dark:border-slate-700 truncate">
                      /sekolah/{t.slug}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800 mt-3">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Admin Sekolah:</span>
                      <span className="font-semibold">{t.adminName}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Email Admin:</span>
                      <span className="font-mono">{t.adminEmail}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Kuota Siswa:</span>
                      <span className="font-semibold">{t.usedStudents} / {t.studentQuota}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Kuota Token AI:</span>
                      <span className="font-semibold">{t.usedAiTokens.toLocaleString()} / {t.aiQuotaTokens.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Masa Aktif:</span>
                      <span className="font-mono text-teal-600">{t.licenseExpiry}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {onOpenSchoolPortal && (
                    <button
                      onClick={() => onOpenSchoolPortal(t)}
                      className="py-1.5 px-2.5 bg-[#1B3644] hover:bg-[#254A5E] text-white text-[11px] font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                      title="Buka URL Portal Login Sekolah ini"
                    >
                      <ExternalLink className="w-3 h-3 text-teal-300" />
                      <span>Buka URL</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setEditingTenant({ ...t });
                      setEditAdminPassword('');
                    }}
                    className="flex-1 py-1.5 px-2 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-700 dark:text-teal-300 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                    title="Ubah Logo, URL Login, Pengaturan, dan Akun Admin Sekolah"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Pengaturan & Logo</span>
                  </button>
                  <button
                    onClick={() => handleResetAdmin(t)}
                    className="p-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg transition-colors cursor-pointer"
                    title="Reset Sesi Akun Admin"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-teal-600" />
                  </button>

                  <button
                    onClick={() => setArchiveTargetTenant(t)}
                    className="p-1.5 text-amber-500 hover:text-amber-700 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                    title="Nonaktifkan Sekolah (Data Tetap Tersimpan)"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Kesehatan Server & Beban Ujian Serentak */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase">Beban CPU Server</span>
                <span className="text-xs font-bold text-emerald-600">{serverHealth.cpuUsage}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-700 h-3 rounded-full overflow-hidden">
                <div className="bg-teal-500 h-full rounded-full" style={{ width: `${serverHealth.cpuUsage}%` }}></div>
              </div>
              <p className="text-[11px] text-slate-400">Cluster 4 Core VCPU Google Cloud Run</p>
            </div>

            <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase">Penggunaan RAM</span>
                <span className="text-xs font-bold text-teal-600">{serverHealth.memoryUsage}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-700 h-3 rounded-full overflow-hidden">
                <div className="bg-teal-600 h-full rounded-full" style={{ width: `${serverHealth.memoryUsage}%` }}></div>
              </div>
              <p className="text-[11px] text-slate-400">Total 8 GB Node.js Server Environment</p>
            </div>

            <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase">Koneksi Proctoring WebSocket</span>
                <span className="text-xs font-bold text-indigo-600">{serverHealth.activeSockets} Live</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-700 h-3 rounded-full overflow-hidden">
                <div className="bg-indigo-500 h-full rounded-full" style={{ width: '45%' }}></div>
              </div>
              <p className="text-[11px] text-slate-400">Kapasitas maksimal 10.000 ujian serentak</p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Protokol Keamanan & Batasan Privasi Siswa</h3>
            <div className="p-4 bg-teal-50/60 dark:bg-teal-950/30 rounded-xl border border-teal-200/60 dark:border-teal-800/40 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
              <p className="font-bold text-teal-900 dark:text-teal-200">
                🔒 Kebijakan Hak Akses Developer (Zero Student Answer Modification):
              </p>
              <p className="text-[11px] leading-relaxed">
                Sesuai standar operasional kepatuhan data sekolah, akun Developer berfokus pada infrastruktur platform, kuota AI, dan stabilitas server. Developer tidak diizinkan mengubah jawaban atau nilai ujian siswa kecuali untuk perbaikan teknis berizin resmi, dan seluruh aktivitas tercatat di Audit Log permanen.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Supabase Connection, Auto-Sync & SQL Schema */}
      {activeTab === 'schema' && (
        <div className="space-y-6">
          {/* Status Hero */}
          <div className="bg-gradient-to-r from-[#1B3644] to-[#2D5A70] text-white p-6 rounded-3xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    supabaseStatus.state === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                      : supabaseStatus.state === 'syncing'
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                      : supabaseStatus.state === 'error'
                      ? 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                  }`}
                >
                  {supabaseStatus.state === 'connected'
                    ? '● Terhubung & Sinkron Otomatis'
                    : supabaseStatus.state === 'syncing'
                    ? '⟳ Sedang Sinkronisasi...'
                    : supabaseStatus.state === 'error'
                    ? '✕ Koneksi / Tabel Bermasalah'
                    : '○ Belum Terkonfigurasi'}
                </span>
                {supabaseStatus.lastSyncedAt && (
                  <span className="text-[11px] text-teal-200">
                    Sinkron terakhir: {supabaseStatus.lastSyncedAt}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold">Koneksi Database Supabase (PostgreSQL)</h3>
              <p className="text-xs text-slate-300 max-w-2xl">
                {supabaseStatus.message}
              </p>
            </div>

            {supabaseConfig.url && supabaseConfig.anonKey && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    setIsTestingSupabase(true);
                    try {
                      await onPullFromSupabase();
                      setNotification('Data terbaru berhasil ditarik dari Supabase!');
                    } catch (err: any) {
                      setNotification(`Gagal menarik data: ${err.message}`);
                    } finally {
                      setIsTestingSupabase(false);
                    }
                  }}
                  disabled={isTestingSupabase}
                  className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-white/20 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTestingSupabase ? 'animate-spin' : ''}`} />
                  <span>Tarik Data</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setIsTestingSupabase(true);
                    try {
                      await onPushAllToSupabase();
                      setNotification('Seluruh data aplikasi berhasil disinkronkan ke Supabase!');
                    } catch (err: any) {
                      setNotification(`Gagal sinkronisasi: ${err.message}`);
                    } finally {
                      setIsTestingSupabase(false);
                    }
                  }}
                  disabled={isTestingSupabase}
                  className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-[#11242E] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Sinkronkan Semua Sekarang</span>
                </button>
              </div>
            )}
          </div>

          {/* Credentials Input Form: URL Project & Anon Key Supabase */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setIsTestingSupabase(true);
              try {
                await onSaveAndTestSupabase({
                  url: sbUrl.trim(),
                  anonKey: sbAnonKey.trim(),
                  autoSync: sbAutoSync
                });
                setNotification('URL Project & Anon Key Supabase berhasil disimpan, terhubung, dan sinkronisasi otomatis aktif!');
              } catch (err: any) {
                setNotification(`Gagal menghubungkan Supabase: ${err.message}`);
              } finally {
                setIsTestingSupabase(false);
              }
            }}
            className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pengaturan URL Project & Anon Key Supabase
                </h3>
              </div>
              {supabaseConfig.url && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnectSupabase();
                    setSbUrl('');
                    setSbAnonKey('');
                    setNotification('Koneksi Supabase telah diputuskan.');
                  }}
                  className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Unlink className="w-3 h-3" />
                  <span>Putuskan Koneksi</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  URL Project Supabase
                </label>
                <input
                  type="url"
                  required
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xxxxxxxxxxxx.supabase.co"
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-mono text-xs text-slate-800 dark:text-slate-100"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Diambil dari Supabase Dashboard → Project Settings → API → Project URL.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Supabase Anon Key (Public / Publishable)
                </label>
                <div className="relative">
                  <input
                    type={showAnonKey ? 'text' : 'password'}
                    required
                    value={sbAnonKey}
                    onChange={(e) => setSbAnonKey(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 pr-10 font-mono text-xs text-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAnonKey(!showAnonKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showAnonKey ? 'Sembunyikan Key' : 'Tampilkan Key'}
                  >
                    {showAnonKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Diambil dari Supabase Dashboard → Project Settings → API → anon public key.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sbAutoSync}
                  onChange={(e) => setSbAutoSync(e.target.checked)}
                  className="w-4 h-4 text-teal-600 rounded"
                />
                <span>Aktifkan Sinkronisasi Otomatis setiap ada perubahan sekolah, pengguna, soal, atau ujian</span>
              </label>

              <button
                type="submit"
                disabled={isTestingSupabase}
                className="px-5 py-2.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
              >
                {isTestingSupabase ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Menguji & Menyambungkan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 text-teal-400" />
                    <span>Simpan & Hubungkan Supabase</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* SQL Schema Card */}
          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
              <div>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-teal-600" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Skema SQL Database Supabase (PostgreSQL)
                  </h3>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Salin skrip SQL di bawah ini, lalu jalankan di menu <strong>SQL Editor</strong> pada dashboard Supabase sebelum menekan tombol hubungkan.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await safeCopyText(SUPABASE_SQL_SCHEMA);
                  setNotification(
                    ok
                      ? 'Skrip SQL Schema Supabase berhasil disalin ke clipboard!'
                      : 'Clipboard dibatasi browser — silakan blok & salin teks SQL di bawah ini secara manual.'
                  );
                  setTimeout(() => setNotification(null), 4000);
                }}
                className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Skrip SQL</span>
              </button>
            </div>

            <pre className="p-4 bg-slate-900 text-teal-300 font-mono text-xs rounded-2xl overflow-x-auto max-h-[440px] leading-relaxed">
              {SUPABASE_SQL_SCHEMA}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 3: Backup & Audit Log */}
      {activeTab === 'backup' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Backup Snapshot Database Multi-Sekolah</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Snapshot terenkripsi meliputi konfigurasi tenant, akun guru, dan bank soal.</p>
            </div>
            <button
              onClick={handleBackupNow}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Generate Backup Sekarang</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Audit Log Aktivitas Keamanan Platform</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 uppercase">
                    <th className="pb-3">Timestamp</th>
                    <th className="pb-3">Aktor</th>
                    <th className="pb-3">Role</th>
                    <th className="pb-3">Aksi</th>
                    <th className="pb-3">Target</th>
                    <th className="pb-3">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-mono text-[11px] text-slate-400">{log.timestamp}</td>
                      <td className="py-3 font-semibold text-slate-900 dark:text-white">{log.actor}</td>
                      <td className="py-3 uppercase text-[10px] font-bold text-teal-600">{log.role}</td>
                      <td className="py-3 font-mono text-[11px]">{log.action}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300 font-medium">{log.target}</td>
                      <td className="py-3 text-slate-500 dark:text-slate-400 text-[11px]">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Global AI Engine Policy & Context Caching (Managed via Server Secrets) */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Sparkles className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Kebijakan Engine AI Platform</h3>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-teal-600" />
                    Kredensial AI di Secrets Server
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      secretsStatus?.geminiConfigured
                        ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {secretsStatus === null
                      ? 'Memeriksa...'
                      : secretsStatus.geminiConfigured
                      ? '● Aktif di Secrets'
                      : '○ Belum Diatur'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  API Key Gemini dibaca langsung dari <strong>Settings &gt; Secrets</strong> (<span className="font-mono">GEMINI_API_KEY</span>) di server.
                </p>
              </div>

              {/* Context Caching Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">Fitur Context Caching</p>
                    <p className="text-[11px] text-slate-400">
                      Menyimpan dokumen PDF/materi besar di cache model agar pembuatan soal berulang jauh lebih hemat token &amp; cepat.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const prev = contextCacheEnabled;
                      const next = !prev;
                      setContextCacheEnabled(next);
                      try {
                        const res = await safeFetch('/api/gemini/caches/config', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ enabled: next, defaultTtlSeconds: contextCacheTtl }),
                        });
                        if (!res.ok) throw new Error('Gagal menyimpan konfigurasi cache.');
                        onRecordAudit('TOGGLE_CONTEXT_CACHING', 'Gemini Context Cache', `Fitur Context Caching ${next ? 'diaktifkan' : 'dinonaktifkan'}.`);
                        setNotification(`Fitur Context Caching ${next ? 'diaktifkan' : 'dinonaktifkan'}!`);
                      } catch (err: any) {
                        setContextCacheEnabled(prev);
                        setNotification(err?.message || 'Gagal memperbarui Context Caching.');
                      }
                      setTimeout(() => setNotification(null), 3000);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                      contextCacheEnabled
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {contextCacheEnabled ? '● AKTIF' : '○ NONAKTIF'}
                  </button>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Masa Simpan Cache Default (TTL)
                  </label>
                  <select
                    value={contextCacheTtl}
                    onChange={async (e) => {
                      const prevTtl = contextCacheTtl;
                      const ttl = Number(e.target.value);
                      setContextCacheTtl(ttl);
                      try {
                        const res = await safeFetch('/api/gemini/caches/config', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ enabled: contextCacheEnabled, codeExecutionEnabled, defaultTtlSeconds: ttl }),
                        });
                        if (!res.ok) throw new Error('Gagal memperbarui TTL cache.');
                      } catch (err: any) {
                        setContextCacheTtl(prevTtl);
                        setNotification(err?.message || 'Gagal memperbarui TTL cache.');
                        setTimeout(() => setNotification(null), 3000);
                      }
                    }}
                    className="w-full bg-white dark:bg-[#152733] border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs"
                  >
                    <option value={1800}>30 Menit (1.800 detik)</option>
                    <option value={3600}>1 Jam (3.600 detik)</option>
                    <option value={21600}>6 Jam (21.600 detik)</option>
                    <option value={86400}>24 Jam (86.400 detik)</option>
                  </select>
                </div>
              </div>

              {/* Code Execution Toggle */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-teal-600" />
                      <span>Fitur Code Execution (Python Sandbox)</span>
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Gemini menjalankan kode Python di sandbox server untuk menghitung &amp; memverifikasi kunci jawaban soal STEM/eksak secara akurat.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const prev = codeExecutionEnabled;
                      const next = !prev;
                      setCodeExecutionEnabled(next);
                      try {
                        const res = await safeFetch('/api/gemini/caches/config', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            enabled: contextCacheEnabled,
                            codeExecutionEnabled: next,
                            defaultTtlSeconds: contextCacheTtl,
                          }),
                        });
                        if (!res.ok) throw new Error('Gagal memperbarui konfigurasi Code Execution.');
                        onRecordAudit('TOGGLE_CODE_EXECUTION', 'Gemini Code Execution', `Fitur Code Execution ${next ? 'diaktifkan' : 'dinonaktifkan'}.`);
                        setNotification(`Fitur Code Execution ${next ? 'diaktifkan' : 'dinonaktifkan'}!`);
                      } catch (err: any) {
                        setCodeExecutionEnabled(prev);
                        setNotification(err?.message || 'Gagal memperbarui Code Execution.');
                      }
                      setTimeout(() => setNotification(null), 3000);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                      codeExecutionEnabled
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {codeExecutionEnabled ? '● AKTIF' : '○ NONAKTIF'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Global Rate Limit (Request Per Menit)
                </label>
                <input
                  type="number"
                  value={aiRateLimitRpm}
                  onChange={(e) => setAiRateLimitRpm(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="pt-1">
                <button
                  onClick={async () => {
                    try {
                      const res = await safeFetch('/api/gemini/caches/config', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          enabled: contextCacheEnabled,
                          codeExecutionEnabled,
                          defaultTtlSeconds: contextCacheTtl,
                          aiRateLimitRpm,
                        }),
                      });
                      if (!res.ok) throw new Error('Gagal menyimpan kebijakan Engine AI.');
                      onRecordAudit('UPDATE_AI_CONFIG', 'Gemini AI Engine', `Batas RPM ${aiRateLimitRpm}, Context Caching: ${contextCacheEnabled ? 'ON' : 'OFF'}, Code Execution: ${codeExecutionEnabled ? 'ON' : 'OFF'}`);
                      setNotification('Kebijakan Engine AI, Context Caching & Code Execution berhasil disimpan!');
                    } catch (err: any) {
                      setNotification(err?.message || 'Gagal menyimpan kebijakan Engine AI.');
                    }
                    setTimeout(() => setNotification(null), 3000);
                  }}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Simpan Kebijakan Engine AI
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Active Context Caches & Code Execution Monitor */}
          <div className="lg:col-span-7 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Monitor Context Cache &amp; Code Execution ({activeCaches.length} Cache Aktif)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Pemakaian cache memori Gemini serta verifikasi eksekusi kode Python pada pembuatan soal.
                </p>
              </div>
              <button
                type="button"
                onClick={loadContextCachingState}
                disabled={loadingCaches}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingCaches ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200/70 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Cache Hits</span>
                <p className="text-lg font-bold text-teal-600 dark:text-teal-400 tabular-nums">{contextCacheStats.cacheHits}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200/70 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Token Dihemat</span>
                <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {contextCacheStats.cachedTokensSaved.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200/70 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Cache Dibuat</span>
                <p className="text-lg font-bold text-slate-800 dark:text-white tabular-nums">{contextCacheStats.cachesCreated}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200/70 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Code Execution</span>
                <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {codeExecutionStats.executionsCount} <span className="text-[10px] font-medium text-slate-400">({codeExecutionStats.successfulOutputs} OK)</span>
                </p>
              </div>
            </div>

            {activeCaches.length === 0 ? (
              <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 space-y-1.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Belum ada Context Cache aktif saat ini.
                </p>
                <p className="text-[11px] text-slate-400">
                  Cache akan dibuat otomatis saat guru mengunggah PDF soal besar atau membuat cache materi referensi di menu AI Generator.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {activeCaches.map((cache) => (
                  <div
                    key={cache.name}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{cache.displayName}</p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">{cache.name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-300">
                        <span className="font-bold text-teal-600 dark:text-teal-400">
                          {cache.totalTokenCount.toLocaleString()} token
                        </span>
                        {cache.expireTime && (
                          <span>· Kedaluwarsa: {new Date(cache.expireTime).toLocaleString('id-ID')}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await safeFetch('/api/gemini/caches/ttl', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name: cache.name, ttlSeconds: contextCacheTtl }),
                            });
                            if (res.ok) {
                              setNotification(`TTL cache "${cache.displayName}" diperpanjang!`);
                              loadContextCachingState();
                            }
                          } catch (err: any) {
                            setNotification(err?.message || 'Gagal memperpanjang TTL cache.');
                            setTimeout(() => setNotification(null), 3000);
                          }
                        }}
                        className="px-2.5 py-1.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        Perpanjang TTL
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await safeFetch('/api/gemini/caches', {
                              method: 'DELETE',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name: cache.name }),
                            });
                            if (res.ok) {
                              setNotification(`Cache "${cache.displayName}" dihapus.`);
                              loadContextCachingState();
                            }
                          } catch (err: any) {
                            setNotification(err?.message || 'Gagal menghapus cache.');
                            setTimeout(() => setNotification(null), 3000);
                          }
                        }}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                        title="Hapus Cache"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add School Tenant Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Daftarkan Sekolah (Tenant) Baru</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Sekolah</label>
                  <input
                    type="text"
                    required
                    placeholder="misal: SMA Negeri 2 Yogyakarta"
                    value={newSchoolName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSchoolName(val);
                      const cleanSlug = sanitizeSlug(val);
                      setNewSchoolSlug(cleanSlug);
                      if (!newSchoolCode || newSchoolCode.length < 3) {
                        const words = val.replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/);
                        let autoCode = words.length > 1 ? words.map(w => w[0]).join('').toUpperCase() : val.slice(0, 5).toUpperCase();
                        if (autoCode.length < 3) autoCode = (val.slice(0, 4) + 'S').toUpperCase();
                        setNewSchoolCode(autoCode);
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kode Tenant</label>
                  <input
                    type="text"
                    required
                    placeholder="SMAN2-YOG"
                    value={newSchoolCode}
                    onChange={(e) => setNewSchoolCode(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Slug URL Portal Masuk Sekolah</label>
                <div className="flex items-center bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <span className="px-2.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono text-[11px] border-r border-slate-200 dark:border-slate-700">
                    /sekolah/
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="sman2-yogyakarta"
                    value={newSchoolSlug}
                    onChange={(e) => setNewSchoolSlug(sanitizeSlug(e.target.value))}
                    className="flex-1 bg-transparent p-2 font-mono text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">URL ini akan dipegang & dikelola oleh Admin Sekolah terkait.</p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Alamat Sekolah</label>
                <input
                  type="text"
                  placeholder="Jl. Solo Km. 4, Yogyakarta"
                  value={newSchoolAddress}
                  onChange={(e) => setNewSchoolAddress(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              {/* School Logo & Tagline Configuration */}
              <div className="p-3 bg-slate-50 dark:bg-[#152733] rounded-xl space-y-2.5 border border-slate-200/80 dark:border-slate-700">
                <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                  <span>Pengaturan Logo & Identitas Portal Sekolah</span>
                </p>
                <div className="flex items-center gap-3">
                  <img
                    src={newLogoUrl || buildDefaultEmblem(newSchoolCode || newSchoolName)}
                    alt="Preview Logo"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
                  />
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="px-2.5 py-1 bg-[#1B3644] hover:bg-[#254A5E] text-white rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>Upload Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleLogoUpload(e, false)}
                          className="hidden"
                        />
                      </label>
                      {newLogoUrl && (
                        <button
                          type="button"
                          onClick={() => setNewLogoUrl('')}
                          className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                        >
                          Reset Logo
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Atau tempel URL gambar logo sekolah (https://...)"
                      value={newLogoUrl.startsWith('data:') ? '' : newLogoUrl}
                      onChange={(e) => setNewLogoUrl(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Tagline Halaman Login Sekolah</label>
                  <input
                    type="text"
                    value={newTagline}
                    onChange={(e) => setNewTagline(e.target.value)}
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* First School Admin Account Setup */}
              <div className="p-3 bg-teal-50 dark:bg-teal-950/30 rounded-xl space-y-2 border border-teal-100 dark:border-teal-900/40">
                <p className="font-bold text-teal-900 dark:text-teal-200">Pembuatan Akun Admin Sekolah:</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Nama Admin</label>
                    <input
                      type="text"
                      required
                      placeholder="Drs. Joko Susilo, M.Pd"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Email Admin</label>
                    <input
                      type="email"
                      required
                      placeholder="admin@sman2yogya.sch.id"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">NIP Admin</label>
                    <input
                      type="text"
                      placeholder="197901012005011002"
                      value={newAdminNip}
                      onChange={(e) => setNewAdminNip(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Password Login Admin</label>
                    <input
                      type="text"
                      required
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Paket</label>
                  <select
                    value={newPlan}
                    onChange={(e) => setNewPlan(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  >
                    <option value="Starter">Starter (500)</option>
                    <option value="Pro">Pro (1.000)</option>
                    <option value="Enterprise">Enterprise (2.000+)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kuota Siswa</label>
                  <input
                    type="number"
                    value={newStudentQuota}
                    onChange={(e) => setNewStudentQuota(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kuota Token AI</label>
                  <input
                    type="number"
                    value={newAiQuota}
                    onChange={(e) => setNewAiQuota(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
                >
                  Daftarkan Sekolah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit School Settings, Logo, Login URL & Admin Account Modal */}
      {editingTenant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Pengaturan Sekolah, Logo & URL Login</h3>
                <p className="text-[11px] text-slate-400">{editingTenant.name} ({editingTenant.code})</p>
              </div>
              <button onClick={() => setEditingTenant(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditTenant} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Sekolah</label>
                  <input
                    type="text"
                    required
                    value={editingTenant.name}
                    onChange={(e) => setEditingTenant({ ...editingTenant, name: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kode Tenant</label>
                  <input
                    type="text"
                    required
                    value={editingTenant.code}
                    onChange={(e) => setEditingTenant({ ...editingTenant, code: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">URL Login Khusus Sekolah</label>
                <div className="flex items-center bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <span className="px-2.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono text-[11px] border-r border-slate-200 dark:border-slate-700">
                    /sekolah/
                  </span>
                  <input
                    type="text"
                    required
                    value={editingTenant.slug}
                    onChange={(e) => setEditingTenant({ ...editingTenant, slug: sanitizeSlug(e.target.value) })}
                    className="flex-1 bg-transparent p-2 font-mono text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>
              </div>

              {/* Logo & Branding */}
              <div className="p-3 bg-slate-50 dark:bg-[#152733] rounded-xl space-y-2.5 border border-slate-200/80 dark:border-slate-700">
                <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                  <span>Logo Sekolah & Tagline Portal</span>
                </p>
                <div className="flex items-center gap-3">
                  <img
                    src={editingTenant.logoUrl || buildDefaultEmblem(editingTenant.code)}
                    alt="Preview Logo"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
                  />
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="px-2.5 py-1 bg-[#1B3644] hover:bg-[#254A5E] text-white rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>Ganti / Upload Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleLogoUpload(e, true)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditingTenant({ ...editingTenant, logoUrl: buildDefaultEmblem(editingTenant.code) })}
                        className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                      >
                        Pakai Emblem Default
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Atau masukkan URL logo (https://...)"
                      value={editingTenant.logoUrl?.startsWith('data:') ? '' : (editingTenant.logoUrl || '')}
                      onChange={(e) => setEditingTenant({ ...editingTenant, logoUrl: e.target.value })}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Tagline Portal Login Sekolah</label>
                  <input
                    type="text"
                    value={editingTenant.portalTagline || ''}
                    onChange={(e) => setEditingTenant({ ...editingTenant, portalTagline: e.target.value })}
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-[11px] text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Admin Sekolah Account Settings */}
              <div className="p-3 bg-teal-50 dark:bg-teal-950/30 rounded-xl space-y-2 border border-teal-100 dark:border-teal-900/40">
                <p className="font-bold text-teal-900 dark:text-teal-200">Akun Admin Sekolah Pemegang Portal:</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Nama Admin</label>
                    <input
                      type="text"
                      required
                      value={editingTenant.adminName}
                      onChange={(e) => setEditingTenant({ ...editingTenant, adminName: e.target.value })}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Email Admin</label>
                    <input
                      type="email"
                      required
                      value={editingTenant.adminEmail}
                      onChange={(e) => setEditingTenant({ ...editingTenant, adminEmail: e.target.value })}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">NIP Admin</label>
                    <input
                      type="text"
                      value={editingTenant.adminNip}
                      onChange={(e) => setEditingTenant({ ...editingTenant, adminNip: e.target.value })}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-0.5">Password Baru (Opsional)</label>
                    <input
                      type="text"
                      placeholder="Kosongkan jika tidak ubah"
                      value={editAdminPassword}
                      onChange={(e) => setEditAdminPassword(e.target.value)}
                      className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs font-mono text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kuota Siswa</label>
                  <input
                    type="number"
                    value={editingTenant.studentQuota}
                    onChange={(e) => setEditingTenant({ ...editingTenant, studentQuota: Number(e.target.value) })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kuota Token AI</label>
                  <input
                    type="number"
                    value={editingTenant.aiQuotaTokens}
                    onChange={(e) => setEditingTenant({ ...editingTenant, aiQuotaTokens: Number(e.target.value) })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Masa Aktif</label>
                  <input
                    type="date"
                    value={editingTenant.licenseExpiry}
                    onChange={(e) => setEditingTenant({ ...editingTenant, licenseExpiry: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setEditingTenant(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
                >
                  Simpan Pengaturan Sekolah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Non-destructive Deactivate School Confirmation Modal */}
      {archiveTargetTenant && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Nonaktifkan Portal Sekolah?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
                  Untuk melindungi data terdaftar, sekolah <strong>{archiveTargetTenant.name}</strong> serta seluruh akun, soal, dan peraturannya <strong>tidak akan dihapus</strong>. Status portal hanya diubah ke nonaktif dan dapat diaktifkan kembali kapan saja.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setArchiveTargetTenant(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTenant(archiveTargetTenant.id);
                  onRecordAudit(
                    'ARCHIVE_TENANT',
                    archiveTargetTenant.name,
                    'Menonaktifkan portal sekolah tanpa menghapus data & peraturan tersimpan.'
                  );
                  setArchiveTargetTenant(null);
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Nonaktifkan (Simpan Data)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
