import React, { useState } from 'react';
import { 
  Package, 
  Layers, 
  TrendingUp, 
  AlertTriangle, 
  Users, 
  MoreVertical, 
  Info, 
  Play, 
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  FileText
} from 'lucide-react';
import { Exam, ExamAttempt, ViolationLog } from '../types';
import { MOCK_TOP_CLASSES, MOCK_TREND_DATA } from '../mockData';

interface DashboardOverviewProps {
  exams: Exam[];
  attempts: ExamAttempt[];
  violations: ViolationLog[];
  onStartExam: (exam: Exam) => void;
  onNavigateTab: (tab: string) => void;
  userRole: string;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  exams,
  attempts,
  violations,
  onStartExam,
  onNavigateTab,
  userRole,
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState('Last 6 months');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  // Quick stats
  const totalQuestions = exams.reduce((acc, ex) => acc + ex.questions.length, 0) + 5400; // Realistic large question bank
  const totalCompletedSessions = attempts.length + 2856;
  const violationCount = violations.length + 8; // 38 total violations matching reference
  const activeExam = exams.find((e) => e.status === 'active') || exams[0];

  return (
    <div className="space-y-6 animate-fadeIn pb-10">
      {/* SECTION 1: Over View (Row of 4 Cards from photo) */}
      <div>
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 tracking-wide">
          Over View
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Products -> Total Bank Soal */}
          <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-[#E3F5EC] dark:bg-emerald-950/40 text-[#22A06B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                {totalQuestions.toLocaleString()}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">Total Soal Ujian</p>
            </div>
          </div>

          {/* Card 2: Orders -> Sesi Ujian */}
          <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-[#E6F3F7] dark:bg-teal-950/40 text-[#1E7D98] dark:text-teal-400 flex items-center justify-center shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                {totalCompletedSessions.toLocaleString()}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">Sesi Ujian Selesai</p>
            </div>
          </div>

          {/* Card 3: Total Stock -> Tingkat Kelulusan / Integritas */}
          <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-xl bg-[#EAF6ED] dark:bg-green-950/40 text-[#2EA268] dark:text-green-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                94.8%
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">Tingkat Integritas</p>
            </div>
          </div>

          {/* Card 4: Special Peach Alert Card (Out of Stock -> Pelanggaran Terdeteksi) */}
          <div className="bg-[#FDF1EC] dark:bg-[#2B1F1C] p-5 rounded-2xl border border-[#FADCD0] dark:border-rose-900/40 shadow-xs flex items-center justify-between relative hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#F8DDD1] dark:bg-rose-900/50 text-[#D9532F] dark:text-rose-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-[#4A2016] dark:text-rose-100 tabular-nums tracking-tight">
                  {violationCount}
                </h3>
                <p className="text-xs text-[#8A5243] dark:text-rose-300 font-medium mt-0.5">Pelanggaran Terdeteksi</p>
              </div>
            </div>

            {/* Info tooltip icon matching reference photo */}
            <div className="relative">
              <button 
                onMouseEnter={() => setShowTooltip(true)}
                onMouseLeave={() => setShowTooltip(false)}
                onClick={() => onNavigateTab('proctoring')}
                className="text-[#B86B56] hover:text-[#8A5243] p-1 cursor-pointer"
                title="Lihat detail audit pelanggaran"
              >
                <Info className="w-4 h-4" />
              </button>

              {showTooltip && (
                <div className="absolute right-0 bottom-full mb-2 w-48 bg-slate-900 text-white text-[11px] rounded-lg p-2 shadow-xl z-20 pointer-events-none">
                  Pelanggaran anti-nyontek: Tab-switch, wajah tidak terlihat, dan percobaan salin/tempel.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: Middle Row (3 Columns: Users, Donut Chart, Top Classes Horizontal Bar Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Column 1: No of users (Left Card) */}
        <div className="lg:col-span-3 bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
                No of users
              </h3>
              <div className="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {showUserMenu && (
                  <div className="absolute right-0 mt-1 w-40 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-20 text-xs">
                    <button
                      onClick={() => {
                        onNavigateTab('users');
                        setShowUserMenu(false);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Buka Data Siswa
                    </button>
                    <button
                      onClick={() => setShowUserMenu(false)}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      Export CSV
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 my-2">
              <div className="w-12 h-12 rounded-xl bg-[#E7F3FA] dark:bg-sky-950/40 text-[#2683B5] dark:text-sky-300 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  1,420
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Peserta Aktif</p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4">
            <button
              onClick={() => onNavigateTab('users')}
              className="w-full py-2 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-200 rounded-xl transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Kelola Daftar Siswa</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Column 2: Inventory Values -> Status Kepatuhan Anti-Nyontek (Donut Chart) */}
        <div className="lg:col-span-4 bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
              Kepatuhan Anti-Nyontek
            </h3>
            <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-2 py-0.5 rounded-md">
              Real-time
            </span>
          </div>

          {/* Custom SVG Donut Chart exactly matching Nirmal Kumar photo */}
          <div className="flex items-center justify-around py-2">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                {/* Background Ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="#E2ECF0"
                  strokeWidth="20"
                  className="dark:stroke-slate-700"
                />
                {/* 32% Light Teal Segment */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="#91BFD3"
                  strokeWidth="20"
                  strokeDasharray="238.76"
                  strokeDashoffset="162.35"
                  className="transition-all duration-700"
                />
                {/* 68% Dark Teal Segment */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="#47778E"
                  strokeWidth="20"
                  strokeDasharray="238.76"
                  strokeDashoffset="76.4"
                  className="transition-all duration-700"
                />
              </svg>
              {/* Inner Hole text labels */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">68%</span>
                <span className="text-[9px] text-slate-400">Jujur</span>
              </div>
            </div>

            {/* Chart Legend matching photo */}
            <div className="space-y-3 pl-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="w-3.5 h-3.5 rounded bg-[#91BFD3] shrink-0"></span>
                <div className="text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 block">Siswa Tertib</span>
                  <span className="font-bold text-slate-800 dark:text-white">68% (965)</span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="w-3.5 h-3.5 rounded bg-[#47778E] shrink-0"></span>
                <div className="text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 block">Dalam Pengawasan</span>
                  <span className="font-bold text-slate-800 dark:text-white">32% (455)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 text-center pt-2">
            Sensor tab switch & pemantau kamera aktif
          </div>
        </div>

        {/* Column 3: Top 10 Stores by sales -> Top Kelas Berdasarkan Skor (Horizontal Bar Chart) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
              Top Kelas Berdasarkan Rata-rata Skor
            </h3>
            <span className="text-[10px] text-slate-400">Semester Ini</span>
          </div>

          {/* Horizontal Bar Chart rows matching photo */}
          <div className="space-y-2.5 overflow-hidden">
            {MOCK_TOP_CLASSES.map((cls) => (
              <div key={cls.name} className="flex items-center gap-3 text-xs">
                <span className="w-24 text-[11px] text-slate-600 dark:text-slate-300 font-medium truncate">
                  {cls.name}
                </span>

                {/* Progress bar container */}
                <div className="flex-1 bg-slate-100 dark:bg-slate-700/60 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[#47778E] dark:bg-teal-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${(cls.score / 100) * 100}%` }}
                  ></div>
                </div>

                <span className="w-10 text-right text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                  {cls.score}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 text-right">
            <button
              onClick={() => onNavigateTab('grades')}
              className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline font-semibold"
            >
              Lihat seluruh rekap nilai →
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: Bottom Wide Card (Expense vs Profit -> Tren Nilai Ujian vs Tingkat Pelanggaran) */}
      <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide">
              Tren Nilai Ujian vs Pelanggaran
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Korelasi antara penerapan penguncian layar otomatis dengan peningkatan skor kejujuran.
            </p>
          </div>

          {/* Filter dropdown matching photo */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3EA275]"></span>
                <span>Rata-rata Skor</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E08A6F]"></span>
                <span>Tingkat Pelanggaran</span>
              </span>
            </div>

            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs rounded-lg px-2.5 py-1 text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="Last 6 months">Last 6 months</option>
              <option value="Semester 1">Semester 1</option>
              <option value="Tahun Ini">Tahun Ajaran 2026</option>
            </select>
          </div>
        </div>

        {/* Custom SVG Dual-Area Bezier Curve Chart matching photo */}
        <div className="relative h-56 w-full pt-4">
          <svg viewBox="0 0 700 200" className="w-full h-full overflow-visible">
            {/* Horizontal Grid lines */}
            <line x1="40" y1="30" x2="680" y2="30" stroke="#EAEFF2" className="dark:stroke-slate-700/50" strokeDasharray="3 3" />
            <line x1="40" y1="80" x2="680" y2="80" stroke="#EAEFF2" className="dark:stroke-slate-700/50" strokeDasharray="3 3" />
            <line x1="40" y1="130" x2="680" y2="130" stroke="#EAEFF2" className="dark:stroke-slate-700/50" strokeDasharray="3 3" />
            <line x1="40" y1="180" x2="680" y2="180" stroke="#EAEFF2" className="dark:stroke-slate-700/50" />

            {/* Y Axis Labels */}
            <text x="25" y="34" className="text-[10px] fill-slate-400 font-mono" textAnchor="end">100</text>
            <text x="25" y="84" className="text-[10px] fill-slate-400 font-mono" textAnchor="end">75</text>
            <text x="25" y="134" className="text-[10px] fill-slate-400 font-mono" textAnchor="end">50</text>
            <text x="25" y="184" className="text-[10px] fill-slate-400 font-mono" textAnchor="end">25</text>

            <defs>
              <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3EA275" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#3EA275" stopOpacity="0.0" />
              </linearGradient>
              <linearGradient id="violationGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E08A6F" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#E08A6F" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Area & Curve 1: Violation Rate (Salmon/Peach Wave in photo) */}
            <path
              d="M 60 140 C 140 120, 200 150, 280 135 C 360 120, 420 100, 480 130 C 540 160, 620 170, 660 175 L 660 180 L 60 180 Z"
              fill="url(#violationGradient)"
            />
            <path
              d="M 60 140 C 140 120, 200 150, 280 135 C 360 120, 420 100, 480 130 C 540 160, 620 170, 660 175"
              fill="none"
              stroke="#E08A6F"
              strokeWidth="2.5"
            />

            {/* Area & Curve 2: Average Score (Teal/Green Wave in photo) */}
            <path
              d="M 60 110 C 140 100, 200 115, 280 90 C 360 65, 420 80, 480 50 C 540 30, 620 20, 660 15 L 660 180 L 60 180 Z"
              fill="url(#scoreGradient)"
            />
            <path
              d="M 60 110 C 140 100, 200 115, 280 90 C 360 65, 420 80, 480 50 C 540 30, 620 20, 660 15"
              fill="none"
              stroke="#3EA275"
              strokeWidth="2.5"
            />

            {/* Peak Indicator Callout: Highest Profit -> Highest Score */}
            <g transform="translate(600, 15)">
              <rect x="-35" y="-22" width="70" height="18" rx="4" fill="#1C3B4A" />
              <text x="0" y="-10" textAnchor="middle" fill="#FFFFFF" className="text-[9px] font-bold">
                Skor 95.8
              </text>
              <circle cx="0" cy="0" r="4" fill="#3EA275" stroke="#FFFFFF" strokeWidth="2" />
            </g>

            {/* Low violation callout */}
            <g transform="translate(480, 130)">
              <rect x="-40" y="-22" width="80" height="18" rx="4" fill="#D9532F" />
              <text x="0" y="-10" textAnchor="middle" fill="#FFFFFF" className="text-[9px] font-bold">
                Pelanggaran 1.8%
              </text>
              <circle cx="0" cy="0" r="4" fill="#D9532F" stroke="#FFFFFF" strokeWidth="2" />
            </g>

            {/* Month Ticks matching photo */}
            {MOCK_TREND_DATA.map((item, idx) => {
              const xPos = 60 + idx * 100;
              return (
                <text
                  key={item.month}
                  x={xPos}
                  y="198"
                  textAnchor="middle"
                  className="text-[10px] fill-slate-500 dark:fill-slate-400 font-medium"
                >
                  {item.month}
                </text>
              );
            })}
          </svg>
        </div>
      </div>

      {/* QUICK ACTIONS BAR: Start Exam or AI Question Generator */}
      {activeExam && (
      <div className="bg-gradient-to-r from-[#1B3644] to-[#2B546B] text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full text-teal-200">
              Ujian Terjadwal Aktif
            </span>
            <span className="text-xs text-teal-200">· Anti-Nyontek Ketat</span>
          </div>
          <h3 className="text-lg font-bold">{activeExam.title}</h3>
          <p className="text-xs text-slate-300">
            Durasi: {activeExam.durationMinutes} Menit · {activeExam.questions.length} Soal · Pengawas: {activeExam.teacherName}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 w-full md:w-auto">
          <button
            onClick={() => onNavigateTab('question_bank')}
            className="flex-1 md:flex-none px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors border border-white/20"
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-300" />
            <span>Bank Soal AI</span>
          </button>

          <button
            onClick={() => onStartExam(activeExam)}
            className="flex-1 md:flex-none px-6 py-2.5 bg-teal-500 hover:bg-teal-400 text-[#11242E] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md hover:scale-105"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Mulai Ujian Sekarang</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
};
