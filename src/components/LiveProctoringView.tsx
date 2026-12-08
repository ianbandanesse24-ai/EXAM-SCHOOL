import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, UserX, Send, Lock, CheckCircle2, Users } from 'lucide-react';
import { Exam, ExamAttempt, User, ViolationLog } from '../types';

interface LiveProctoringViewProps {
  currentUser: User;
  exams: Exam[];
  users: User[];
  attempts: ExamAttempt[];
  violations: ViolationLog[];
  onSendWarning: (studentName: string, examTitle?: string) => void;
  onDisqualify: (studentName: string, examTitle?: string) => void;
  onToggleExamTeacherMonitoring?: (examId: string, allow: boolean) => void;
}

interface MonitoredParticipant {
  id: string;
  name: string;
  className: string;
  examTitle: string;
  subject: string;
  status: 'aman' | 'warning' | 'danger' | 'submitted';
  cameraStatus: string;
  violationsCount: number;
  avatar: string;
  scoreLabel?: string;
}

export const LiveProctoringView: React.FC<LiveProctoringViewProps> = ({
  currentUser,
  exams,
  users,
  attempts,
  violations,
  onSendWarning,
  onDisqualify,
  onToggleExamTeacherMonitoring,
}) => {
  const [selectedExamId, setSelectedExamId] = useState<string>('ALL');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const isSchoolAdmin = currentUser.role === 'school_admin' || currentUser.role === 'developer';
  const schoolId = currentUser.schoolId;

  const schoolExams = exams.filter(
    (e) => (!schoolId || !e.schoolId || e.schoolId === schoolId) && (e.approvedByAdmin || e.status === 'active')
  );

  // Rule 2: Admin Sekolah memonitor seluruh ujian; Guru Mapel hanya jika dicentang Admin Sekolah & sesuai mapelnya
  const monitoredExams = isSchoolAdmin
    ? schoolExams
    : schoolExams.filter((e) => {
        if (!e.allowTeacherMonitoring) return false;
        const ownerMatch = e.teacherId === currentUser.id;
        const subjectMatch =
          Boolean(currentUser.subject) &&
          e.subject.trim().toLowerCase() === currentUser.subject!.trim().toLowerCase();
        return ownerMatch || subjectMatch;
      });

  if (!isSchoolAdmin && monitoredExams.length === 0) {
    return (
      <div className="space-y-6 animate-fadeIn pb-12">
        <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl border border-amber-300 dark:border-amber-800 p-8 text-center max-w-2xl mx-auto space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Monitoring Ujian Dikelola Admin Sekolah
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Hak memonitoring seluruh ujian yang berlangsung berada pada <strong>Admin Sekolah</strong>. Guru Mapel tidak memiliki akses monitoring secara default dan hanya dapat memonitoring ujian sesuai mapelnya apabila Admin Sekolah memberi centang izin pada progres ujian.
          </p>
        </div>
      </div>
    );
  }

  const displayedExams =
    selectedExamId === 'ALL'
      ? monitoredExams
      : monitoredExams.filter((e) => e.id === selectedExamId);

  const schoolStudents = users.filter(
    (u) => u.role === 'student' && (!schoolId || !u.schoolId || u.schoolId === schoolId)
  );

  const participantMap = new Map<string, MonitoredParticipant>();

  displayedExams.forEach((ex) => {
    const examAttempts = attempts.filter((a) => a.examId === ex.id);
    const attemptByStudent = new Map<string, ExamAttempt>();
    examAttempts.forEach((a) => {
      attemptByStudent.set(a.studentId, a);
    });

    // Include enrolled students matching targetClasses
    const targetStudents = schoolStudents.filter(
      (s) => !ex.targetClasses?.length || ex.targetClasses.includes(s.className || '')
    );

    targetStudents.forEach((st) => {
      const attempt = attemptByStudent.get(st.id);
      const studentViolations = violations.filter(
        (v) =>
          (v.studentName || '').toLowerCase() === st.name.toLowerCase() &&
          (!v.examTitle || v.examTitle === ex.title)
      );
      const vCount = attempt ? Math.max(attempt.violations.length, studentViolations.length) : studentViolations.length;
      const status: MonitoredParticipant['status'] =
        attempt?.status === 'disqualified' || vCount >= 3
          ? 'danger'
          : vCount > 0
          ? 'warning'
          : attempt
          ? 'submitted'
          : 'aman';

      participantMap.set(`${ex.id}::${st.id}`, {
        id: `${ex.id}::${st.id}`,
        name: st.name,
        className: st.className || '-',
        examTitle: ex.title,
        subject: ex.subject,
        status,
        cameraStatus:
          attempt?.status === 'disqualified'
            ? 'Didiskualifikasi'
            : attempt
            ? 'Selesai / Terkumpul'
            : vCount > 0
            ? `${vCount} Peringatan`
            : 'Siap / Terpantau',
        violationsCount: vCount,
        avatar: st.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        scoreLabel: attempt && typeof attempt.score === 'number' ? `Nilai: ${attempt.score}` : undefined,
      });
    });

    // Ensure attempts from students outside current targetClasses filter are also shown
    examAttempts.forEach((att) => {
      const key = `${ex.id}::${att.studentId}`;
      if (!participantMap.has(key)) {
        const vCount = att.violations.length;
        const status: MonitoredParticipant['status'] =
          att.status === 'disqualified' || vCount >= 3
            ? 'danger'
            : vCount > 0
            ? 'warning'
            : 'submitted';

        participantMap.set(key, {
          id: key,
          name: att.studentName,
          className: att.studentClass || '-',
          examTitle: ex.title,
          subject: ex.subject,
          status,
          cameraStatus: att.status === 'disqualified' ? 'Didiskualifikasi' : 'Selesai / Terkumpul',
          violationsCount: vCount,
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
          scoreLabel: typeof att.score === 'number' ? `Nilai: ${att.score}` : undefined,
        });
      }
    });
  });

  const activeParticipants = Array.from(participantMap.values());
  const allowedExamTitles = new Set(displayedExams.map((e) => e.title.toLowerCase()));
  const scopedViolations = violations.filter(
    (v) => !v.examTitle || allowedExamTitles.has(v.examTitle.toLowerCase())
  );

  const safeCount = activeParticipants.filter((p) => p.status === 'aman' || p.status === 'submitted').length;
  const warningCount = activeParticipants.filter((p) => p.status === 'warning').length;
  const dangerCount = activeParticipants.filter((p) => p.status === 'danger').length;

  const handleAction = (type: 'warning' | 'disqualify', name: string, examTitle: string) => {
    if (type === 'warning') {
      onSendWarning(name, examTitle);
      setActionNotice(`Peringatan pop-up darurat telah dikirim ke layar ${name} (${examTitle})!`);
    } else {
      onDisqualify(name, examTitle);
      setActionNotice(`Siswa ${name} telah didiskualifikasi dari ujian ${examTitle}.`);
    }
    setTimeout(() => setActionNotice(null), 4000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>
              {isSchoolAdmin
                ? 'Monitoring Seluruh Ujian Sekolah (Admin Sekolah)'
                : `Monitoring Ujian Mapel (${currentUser.subject || 'Diizinkan Admin Sekolah'})`}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isSchoolAdmin
              ? 'Pemantauan seluruh ujian aktif di sekolah beserta kontrol izin monitoring untuk Guru Mapel.'
              : 'Menampilkan khusus ujian sesuai mata pelajaran yang telah diizinkan oleh Admin Sekolah.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl"
          >
            <option value="ALL">Semua Ujian ({monitoredExams.length})</option>
            {monitoredExams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.subject} · {ex.title}
              </option>
            ))}
          </select>
          <span className="text-xs font-semibold px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800">
            Anti-Nyontek Aktif
          </span>
        </div>
      </div>

      {actionNotice && (
        <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-xs font-medium border border-teal-200 dark:border-teal-800 flex items-center justify-between">
          <span>{actionNotice}</span>
          <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
        </div>
      )}

      {/* KPI Proctoring Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Ujian Dipantau</p>
          <h4 className="text-xl font-bold text-slate-900 dark:text-white mt-1">{displayedExams.length} Ujian</h4>
          <span className="text-[10px] text-teal-600 font-semibold mt-0.5 block">
            {activeParticipants.length} Peserta Terdaftar
          </span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Status Aman / Selesai</p>
          <h4 className="text-xl font-bold text-emerald-600 mt-1">{safeCount} Peserta</h4>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Tanpa indikasi pelanggaran</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Butuh Perhatian</p>
          <h4 className="text-xl font-bold text-amber-500 mt-1">{warningCount} Peserta</h4>
          <span className="text-[10px] text-amber-600 font-semibold mt-0.5 block">1–2 Pelanggaran Terdeteksi</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Kritis / Pelanggaran</p>
          <h4 className="text-xl font-bold text-rose-600 mt-1">{dangerCount} Peserta</h4>
          <span className="text-[10px] text-rose-500 font-semibold mt-0.5 block">{scopedViolations.length} Total Log</span>
        </div>
      </div>

      {/* Progres Ujian Berlangsung */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Progres Ujian Berlangsung ({displayedExams.length})
        </h3>
        {displayedExams.length === 0 ? (
          <div className="p-8 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-1">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="font-bold text-sm text-slate-800 dark:text-slate-200">Belum Ada Ujian Aktif Berlangsung</p>
            <p className="text-xs text-slate-400">Ujian yang telah disetujui dan sedang aktif akan otomatis tampil di sini.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {displayedExams.map((ex) => {
              const examAttempts = attempts.filter((a) => a.examId === ex.id);
              const targetCount = Math.max(
                schoolStudents.filter((s) => !ex.targetClasses?.length || ex.targetClasses.includes(s.className || '')).length,
                ex.enrolledStudentsCount || 0,
                examAttempts.length
              );
              const pct = targetCount > 0 ? Math.min(100, Math.round((examAttempts.length / targetCount) * 100)) : 0;

              return (
                <div key={ex.id} className="p-4 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                      {ex.subject} · {ex.grade} {ex.targetClasses?.length ? `(${ex.targetClasses.join(', ')})` : ''}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-500">Token: {ex.token}</span>
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{ex.title}</h4>
                    <p className="text-[11px] text-slate-400">Guru Mapel: {ex.teacherName}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Progres Peserta: {examAttempts.length} / {targetCount}</span>
                      <span className="font-bold text-teal-600">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  {isSchoolAdmin && onToggleExamTeacherMonitoring && (
                    <label className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(ex.allowTeacherMonitoring)}
                        onChange={(e) => onToggleExamTeacherMonitoring(ex.id, e.target.checked)}
                        className="w-4 h-4 text-teal-600 rounded cursor-pointer"
                      />
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Izinkan Guru Mapel memonitoring ujian sesuai mapelnya
                      </span>
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Camera / Participant Live Grid */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Daftar Peserta Ujian Terpantau ({activeParticipants.length})
        </h3>

        {activeParticipants.length === 0 ? (
          <div className="p-8 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-1">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-bold text-sm text-slate-700 dark:text-slate-200">Belum Ada Peserta pada Ujian Terpilih</p>
            <p className="text-xs text-slate-400">Siswa yang terdaftar pada kelas sasaran atau sedang mengerjakan ujian akan muncul di sini.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {activeParticipants.map((st) => (
              <div
                key={st.id}
                className={`bg-white dark:bg-[#1A2E3B] rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all ${
                  st.status === 'danger'
                    ? 'border-rose-400 dark:border-rose-700 ring-2 ring-rose-400/20'
                    : st.status === 'warning'
                    ? 'border-amber-400 dark:border-amber-700'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="relative h-36 bg-slate-900 overflow-hidden flex items-center justify-center">
                  <img
                    src={st.avatar}
                    alt={st.name}
                    className={`w-full h-full object-cover transition-opacity ${
                      st.status === 'danger' ? 'opacity-30 blur-xs' : 'opacity-90'
                    }`}
                  />

                  <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-md text-[10px] font-bold text-white">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        st.status === 'aman' || st.status === 'submitted'
                          ? 'bg-emerald-400 animate-pulse'
                          : st.status === 'warning'
                          ? 'bg-amber-400'
                          : 'bg-rose-500 animate-ping'
                      }`}
                    />
                    <span>{st.cameraStatus}</span>
                  </div>

                  <div className="absolute bottom-2 right-2 bg-black/65 px-2 py-0.5 rounded text-[10px] font-mono text-white">
                    Pelanggaran: {st.violationsCount}
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{st.name}</h4>
                    <p className="text-[11px] text-slate-400 truncate">{st.className} · {st.subject}</p>
                    {st.scoreLabel && (
                      <p className="text-[10px] font-bold text-teal-600 mt-0.5">{st.scoreLabel}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => handleAction('warning', st.name, st.examTitle)}
                      className="py-1.5 px-2 bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Peringatkan
                    </button>

                    <button
                      onClick={() => handleAction('disqualify', st.name, st.examTitle)}
                      className="py-1.5 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <UserX className="w-3 h-3" /> Diskualifikasi
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Real-time Cheating Audit Log */}
      <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-teal-600" />
            <span>Audit Log Pelanggaran Anti-Nyontek Terbaru</span>
          </h3>
          <span className="text-xs text-slate-400">Total {scopedViolations.length} insiden tercatat</span>
        </div>

        {scopedViolations.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">Belum ada insiden pelanggaran pada ujian yang dipantau.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-700/80 text-slate-400 uppercase tracking-wider text-[10px]">
                  <th className="pb-3">Waktu</th>
                  <th className="pb-3">Siswa</th>
                  <th className="pb-3">Mata Ujian</th>
                  <th className="pb-3">Jenis Pelanggaran</th>
                  <th className="pb-3">Tingkat Bahaya</th>
                  <th className="pb-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {scopedViolations.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-mono text-slate-500 dark:text-slate-400">{v.timestamp}</td>
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">{v.studentName || 'Peserta'}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{v.examTitle || 'Ujian'}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                        {v.details}
                      </span>
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          v.severity === 'high'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            : v.severity === 'medium'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {v.severity}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleAction('warning', v.studentName || 'Siswa', v.examTitle || 'Ujian')}
                        className="text-teal-600 hover:text-teal-700 font-semibold text-[11px] cursor-pointer"
                      >
                        Peringatkan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
