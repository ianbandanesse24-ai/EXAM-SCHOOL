import React, { useState } from 'react';
import { Settings, ShieldCheck, Camera, Maximize, AlertCircle, Save, CheckCircle2, RotateCcw } from 'lucide-react';
import { SystemSettings } from '../types';

interface SystemSettingsViewProps {
  settings: SystemSettings;
  onUpdateSettings: (newSettings: SystemSettings) => void;
}

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [form, setForm] = useState<SystemSettings>(settings);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(form);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleReset = () => {
    const defaults: SystemSettings = {
      maxViolationsAllowed: 3,
      requireCamera: true,
      requireFullscreen: true,
      preventCopyPaste: true,
      autoSubmitOnTimeout: true,
      antiCheatSensitivity: 'Tinggi (Ketat)',
      defaultExamToken: 'EXAM-GUARD-2026',
      cameraCheckIntervalSeconds: 3
    };
    setForm(defaults);
    onUpdateSettings(defaults);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Pengaturan Sistem & Protokol Anti-Nyontek
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Konfigurasi toleransi deteksi kecurangan, sensor kamera, dan kunci layar ujian sekolah.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Standar</span>
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-2 border border-emerald-200 dark:border-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Pengaturan sistem anti-nyontek berhasil disimpan dan langsung diterapkan ke seluruh sesi ujian aktif!</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Anti-Cheat Constraints */}
          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Protokol Keamanan Layar</h3>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Wajibkan Layar Penuh (Fullscreen Lock)</p>
                <p className="text-[11px] text-slate-400">Otomatis meminta izin fullscreen dan mencatat peringatan jika siswa keluar mode ini.</p>
              </div>
              <input
                type="checkbox"
                checked={form.requireFullscreen}
                onChange={(e) => setForm({ ...form, requireFullscreen: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Blokir Klik Kanan, Salin & Tempel</p>
                <p className="text-[11px] text-slate-400">Mencegah siswa menyalin soal atau menempel jawaban dari peramban lain.</p>
              </div>
              <input
                type="checkbox"
                checked={form.preventCopyPaste}
                onChange={(e) => setForm({ ...form, preventCopyPaste: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Auto-Submit saat Waktu Berakhir</p>
                <p className="text-[11px] text-slate-400">Kumpulkan otomatis jawaban terakhir saat penghitung waktu ujian habis.</p>
              </div>
              <input
                type="checkbox"
                checked={form.autoSubmitOnTimeout}
                onChange={(e) => setForm({ ...form, autoSubmitOnTimeout: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded cursor-pointer"
              />
            </div>
          </div>

          {/* Card 2: Camera & Proctoring AI */}
          <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
              <Camera className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Protokol Kamera & Deteksi AI</h3>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Wajibkan Izin Kamera (Webcam On)</p>
                <p className="text-[11px] text-slate-400">Siswa tidak dapat memulai ujian sebelum izin webcam aktif.</p>
              </div>
              <input
                type="checkbox"
                checked={form.requireCamera}
                onChange={(e) => setForm({ ...form, requireCamera: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Batas Maksimal Pelanggaran Sebelum Diskualifikasi
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={form.maxViolationsAllowed}
                  onChange={(e) => setForm({ ...form, maxViolationsAllowed: Number(e.target.value) })}
                  className="flex-1 accent-teal-600 cursor-pointer"
                />
                <span className="w-12 text-center text-xs font-bold py-1 bg-slate-100 dark:bg-slate-700 rounded-lg">
                  {form.maxViolationsAllowed} kali
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Jika siswa berpindah tab atau mematikan kamera melebihi batas ini, ujian otomatis terkunci dan didiskualifikasi.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                Sensitivitas Sistem Proctoring AI
              </label>
              <select
                value={form.antiCheatSensitivity}
                onChange={(e) => setForm({ ...form, antiCheatSensitivity: e.target.value as any })}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-100 outline-none"
              >
                <option value="Tinggi (Ketat)">Tinggi (Ketat - Deteksi Tab, Wajah Hilang & Multi-Orang)</option>
                <option value="Sedang (Standar)">Sedang (Standar - Deteksi Tab & Fullscreen)</option>
                <option value="Rendah (Fleksibel)">Rendah (Fleksibel - Peringatan Saja)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Perubahan Pengaturan</span>
          </button>
        </div>
      </form>
    </div>
  );
};
