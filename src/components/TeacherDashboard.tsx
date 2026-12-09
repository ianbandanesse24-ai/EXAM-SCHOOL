import React, { useState } from 'react';
import { Cpu, Plus, FileText, Sparkles, CheckCircle, AlertCircle, Trash2, Edit3, Shield } from 'lucide-react';
import { Exam, Question } from '../types';
import { safeFetch, safeParseResponseJson } from '../utils/safeFetchJson';
import { RichContentRenderer, ZoomableQuestionImage, ImageLightbox } from './RichContentRenderer';

interface TeacherDashboardProps {
  exams: Exam[];
  onAddExam: (exam: Exam) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ exams, onAddExam }) => {
  const [activeTab, setActiveTab] = useState<'exams' | 'ai_generator'>('exams');
  
  // AI Generator state
  const [subject, setSubject] = useState('Matematika Peminatan');
  const [grade, setGrade] = useState('XII');
  const [topic, setTopic] = useState('Turunan Fungsi Trigonometri');
  const [difficulty, setDifficulty] = useState('Sulit');
  const [count, setCount] = useState(5);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<Question[]>([]);
  const [examTitle, setExamTitle] = useState('Ujian Harian: Turunan Trigonometri');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);

  const handleGenerateQuestions = async () => {
    setIsGenerating(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const response = await safeFetch('/api/gemini/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject,
          grade,
          topic,
          difficulty,
          count,
          questionTypes: ['multiple_choice', 'essay', 'true_false']
        })
      });
      const data = await safeParseResponseJson(response);
      if (data.success) {
        setGeneratedQuestions(data.questions);
        setSuccessMsg(`Berhasil menghasilkan ${data.questions.length} soal ujian berkualitas tinggi dengan Gemini AI!`);
      } else {
        setErrorMsg(data.error || 'Gagal menghasilkan soal.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Terjadi kesalahan koneksi.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublishExam = () => {
    if (generatedQuestions.length === 0) return;
    const newExam: Exam = {
      id: `exam-${Date.now()}`,
      title: examTitle,
      subject,
      grade,
      durationMinutes: 60,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000).toISOString(),
      teacherId: 'teacher-1',
      teacherName: 'Siti Rahmawati, S.Pd',
      status: 'active',
      antiCheatLevel: 'strict',
      questions: generatedQuestions
    };
    onAddExam(newExam);
    setSuccessMsg('Ujian berhasil dipublikasikan dan siap dikerjakan siswa!');
    setGeneratedQuestions([]);
    setActiveTab('exams');
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
        <button
          onClick={() => setActiveTab('exams')}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'exams'
              ? 'bg-[#3b52d4] text-white shadow-md'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          Daftar Ujian & Pengawasan
        </button>
        <button
          onClick={() => setActiveTab('ai_generator')}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
            activeTab === 'ai_generator'
              ? 'bg-[#3b52d4] text-white shadow-md'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>Buat Soal Otomatis (Gemini AI)</span>
        </button>
      </div>

      {activeTab === 'exams' ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-slate-900">Kelola Ujian & Bank Soal</h3>
              <p className="text-xs text-slate-500">Daftar ujian yang aktif dan terjadwal untuk kelas Anda.</p>
            </div>
            <button
              onClick={() => setActiveTab('ai_generator')}
              className="px-4 py-2.5 bg-[#3b52d4] text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Ujian Baru (AI)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {exams.map((exam) => (
              <div key={exam.id} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg">
                      {exam.subject} · Kelas {exam.grade}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg capitalize">
                      {exam.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-lg text-slate-900">{exam.title}</h4>
                  <p className="text-xs text-slate-500 mt-1">Durasi: {exam.durationMinutes} Menit · {exam.questions.length} Soal</p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Shield className="w-4 h-4 text-indigo-600" />
                    <span>Anti-Nyontek ({exam.antiCheatLevel})</span>
                  </div>
                  <button className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors">
                    Monitor Siswa
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* AI Generator Workspace */
        <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <Sparkles className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">Generator Bank Soal Otomatis Berbasis Gemini AI</h3>
              <p className="text-xs text-slate-500">Masukkan parameter ujian dan biarkan AI menyusun soal ujian siap pakai lengkap dengan kunci jawaban dan pembahasannya.</p>
            </div>
          </div>

          {successMsg && (
            <div className="p-4 bg-emerald-50 text-emerald-800 rounded-2xl text-sm flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-rose-50 text-rose-800 rounded-2xl text-sm flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Judul Ujian</label>
              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Mata Pelajaran</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Topik / Materi Spesifik</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Tingkat Kesulitan</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-600"
                >
                  <option value="Mudah">Mudah</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Sulit">Sulit (HOTS)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2">Jumlah Soal</label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-600"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              onClick={handleGenerateQuestions}
              disabled={isGenerating}
              className="px-6 py-3 bg-[#3b52d4] text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-lg disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Gemini AI Sedang Menyusun Soal...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Soal dengan AI</span>
                </>
              )}
            </button>
          </div>

          {/* Generated Questions Preview */}
          {generatedQuestions.length > 0 && (
            <div className="space-y-6 pt-6 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-lg text-slate-900">Hasil Generasi Soal ({generatedQuestions.length})</h4>
                <button
                  onClick={handlePublishExam}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-xl transition-colors shadow-md"
                >
                  Publikasikan Ujian Ini
                </button>
              </div>

              <div className="space-y-4">
                {generatedQuestions.map((q, idx) => (
                  <div key={q.id || idx} className="bg-slate-50 rounded-2xl p-6 border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg">
                        Soal #{idx + 1} ({q.type}) · {q.points} Poin
                      </span>
                    </div>
                    <RichContentRenderer
                      text={q.question}
                      richHtml={q.richHtml}
                      className="font-semibold text-slate-900"
                      onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                    />
                    {(q.imageUrl || q.croppedAreaImageUrl) && (
                      <div className="pt-1">
                        <ZoomableQuestionImage
                          src={q.imageUrl || q.croppedAreaImageUrl || ''}
                          caption={q.imageCaption || 'Gambar Soal'}
                          maxHeightClass="max-h-52"
                          onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                        />
                      </div>
                    )}
                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
                        {q.options.map((opt, oIdx) => {
                          const optImg = q.optionImages?.[oIdx];
                          return (
                            <div key={oIdx} className={`p-2.5 rounded-xl text-xs font-medium border space-y-1.5 ${opt === q.correctAnswer ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                              <div>{String.fromCharCode(65 + oIdx)}. {opt}</div>
                              {optImg && (
                                <ZoomableQuestionImage
                                  src={optImg}
                                  caption={`Gambar Opsi ${String.fromCharCode(65 + oIdx)}`}
                                  maxHeightClass="max-h-28"
                                  onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div className="p-3 bg-white rounded-xl text-xs text-slate-600 border border-slate-100">
                      <span className="font-bold text-slate-900">Pembahasan: </span>
                      {q.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <ImageLightbox
        imageUrl={lightboxImage?.src || null}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
