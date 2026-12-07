import React, { useState } from 'react';
import { Sparkles, Plus, Trash2, Edit3, CheckCircle, AlertCircle, FileText, Download, Check, X, Filter } from 'lucide-react';
import { Question, Exam } from '../types';

interface QuestionBankViewProps {
  questions: Question[];
  onAddQuestion: (q: Question) => void;
  onDeleteQuestion: (id: string) => void;
  onUpdateQuestion: (q: Question) => void;
  onCreateExamFromQuestions: (questions: Question[], title: string, subject: string) => void;
}

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  questions,
  onAddQuestion,
  onDeleteQuestion,
  onUpdateQuestion,
  onCreateExamFromQuestions,
}) => {
  const [activeTab, setActiveTab] = useState<'ai_gen' | 'bank_list'>('ai_gen');

  // AI Generator Form States
  const [subject, setSubject] = useState('Matematika Peminatan');
  const [grade, setGrade] = useState('XII');
  const [topic, setTopic] = useState('Kalkulus & Turunan Trigonometri');
  const [difficulty, setDifficulty] = useState('Sulit');
  const [count, setCount] = useState(5);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedList, setGeneratedList] = useState<Question[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Manual Add/Edit Question Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [formData, setFormData] = useState({
    type: 'multiple_choice' as Question['type'],
    question: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: '',
    explanation: '',
    points: 20,
    subject: 'Matematika Peminatan',
    topic: 'Kalkulus'
  });

  // Filter
  const [filterSubject, setFilterSubject] = useState('Semua');

  const handleGenerateAI = async () => {
    setIsGenerating(true);
    setStatusMessage(null);
    try {
      const response = await fetch('/api/gemini/generate-questions', {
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

      const data = await response.json();
      if (data.success && data.questions?.length > 0) {
        setGeneratedList(data.questions);
        setStatusMessage({
          type: 'success',
          text: `Berhasil membuat ${data.questions.length} butir soal ujian dengan Gemini AI!`
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: data.error || 'Gagal menghasilkan soal dengan AI.'
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err.message || 'Koneksi ke backend bermasalah.'
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveAllGenerated = () => {
    generatedList.forEach((q) => onAddQuestion({ ...q, subject, topic }));
    setStatusMessage({
      type: 'success',
      text: `${generatedList.length} soal berhasil disimpan ke Bank Soal Sekolah!`
    });
    setGeneratedList([]);
    setActiveTab('bank_list');
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const options = formData.type === 'multiple_choice'
      ? [formData.optionA, formData.optionB, formData.optionC, formData.optionD]
      : formData.type === 'true_false'
      ? ['Benar', 'Salah']
      : undefined;

    if (editingQuestion) {
      onUpdateQuestion({
        ...editingQuestion,
        type: formData.type,
        question: formData.question,
        options,
        correctAnswer: formData.correctAnswer,
        explanation: formData.explanation,
        points: Number(formData.points),
        subject: formData.subject,
        topic: formData.topic
      });
    } else {
      const newQ: Question = {
        id: `q-man-${Date.now()}`,
        type: formData.type,
        question: formData.question,
        options,
        correctAnswer: formData.correctAnswer,
        explanation: formData.explanation,
        points: Number(formData.points),
        subject: formData.subject,
        topic: formData.topic
      };
      onAddQuestion(newQ);
    }

    setShowAddModal(false);
    setEditingQuestion(null);
  };

  const handleOpenEdit = (q: Question) => {
    setEditingQuestion(q);
    setFormData({
      type: q.type,
      question: q.question,
      optionA: q.options?.[0] || '',
      optionB: q.options?.[1] || '',
      optionC: q.options?.[2] || '',
      optionD: q.options?.[3] || '',
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      points: q.points,
      subject: q.subject || 'Matematika Peminatan',
      topic: q.topic || 'Umum'
    });
    setShowAddModal(true);
  };

  const filteredQuestions = questions.filter((q) => {
    if (filterSubject !== 'Semua' && q.subject !== filterSubject) return false;
    return true;
  });

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Tab Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Bank Soal & Generator AI
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Buat butir soal otomatis dengan Gemini AI atau kelola bank soal terstandar kurikulum nasional.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('ai_gen')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'ai_gen'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'bg-white dark:bg-[#1A2E3B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-400" />
            <span>AI Question Generator</span>
          </button>
          <button
            onClick={() => setActiveTab('bank_list')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'bank_list'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'bg-white dark:bg-[#1A2E3B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Bank Soal Tersimpan ({questions.length})</span>
          </button>
        </div>
      </div>

      {/* Status Alert Banner */}
      {statusMessage && (
        <div className={`p-4 rounded-2xl text-xs font-medium flex items-center justify-between ${
          statusMessage.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'ai_gen' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Settings */}
          <div className="lg:col-span-5 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-700/60">
              <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Parameter Generator AI</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Didukung Google Gemini 4</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Mata Pelajaran
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tingkat Kelas
                </label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
                >
                  <option value="X">Kelas X (Sepuluh)</option>
                  <option value="XI">Kelas XI (Sebelas)</option>
                  <option value="XII">Kelas XII (Dua Belas)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tingkat Kesulitan
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
                >
                  <option value="Mudah">Mudah (LOTS)</option>
                  <option value="Sedang">Sedang (MOTS)</option>
                  <option value="Sulit">Sulit (HOTS)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Topik / Materi Spesifik
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="misal: Turunan Trigonometri, Hukum Newton, Genetika"
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jumlah Soal Dihasilkan (1 - 10)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
              />
            </div>

            <button
              onClick={handleGenerateAI}
              disabled={isGenerating}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Gemini AI Sedang Merumuskan Soal...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Soal Otomatis (AI)</span>
                </>
              )}
            </button>
          </div>

          {/* Results Area */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Hasil Generasi AI ({generatedList.length} Soal)
              </h3>
              {generatedList.length > 0 && (
                <button
                  onClick={handleSaveAllGenerated}
                  className="px-3.5 py-1.5 bg-[#1B3644] hover:bg-[#2A4D60] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-teal-300" />
                  <span>Simpan Semua ke Bank Soal</span>
                </button>
              )}
            </div>

            {generatedList.length === 0 ? (
              <div className="bg-white dark:bg-[#1A2E3B] p-10 rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
                  <Sparkles className="w-6 h-6 text-teal-500" />
                </div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Belum Ada Soal yang Dihasilkan
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Atur parameter di sebelah kiri lalu klik tombol "Generate Soal Otomatis" untuk menyusun bank soal berbasis AI.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {generatedList.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="bg-white dark:bg-[#1A2E3B] p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                        Soal #{idx + 1} · {q.type} · {q.points} Poin
                      </span>
                      <button
                        onClick={() => {
                          onAddQuestion({ ...q, subject, topic });
                          setGeneratedList((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="text-[11px] font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Simpan
                      </button>
                    </div>

                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                      {q.question}
                    </p>

                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {q.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`p-2 rounded-lg text-[11px] border ${
                              opt === q.correctAnswer
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold'
                                : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="font-bold mr-1.5">{String.fromCharCode(65 + oIdx)}.</span>
                            {opt}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="p-2.5 bg-slate-50 dark:bg-[#1E3340] rounded-lg text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-slate-800 dark:text-slate-200">Kunci Jawaban / Pembahasan: </span>
                      {q.explanation}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* BANK SOAL LIST VIEW */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Filter Mapel:
              </span>
              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className="bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 text-xs rounded-lg px-3 py-1.5 text-slate-700 dark:text-slate-200 outline-none"
              >
                <option value="Semua">Semua Mata Pelajaran</option>
                <option value="Matematika Peminatan">Matematika Peminatan</option>
                <option value="Fisika">Fisika</option>
                <option value="Biologi">Biologi</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditingQuestion(null);
                  setFormData({
                    type: 'multiple_choice',
                    question: '',
                    optionA: '',
                    optionB: '',
                    optionC: '',
                    optionD: '',
                    correctAnswer: '',
                    explanation: '',
                    points: 20,
                    subject: filterSubject !== 'Semua' ? filterSubject : 'Matematika Peminatan',
                    topic: 'Umum'
                  });
                  setShowAddModal(true);
                }}
                className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Soal Manual</span>
              </button>

              <button
                onClick={() => {
                  if (filteredQuestions.length === 0) return;
                  onCreateExamFromQuestions(filteredQuestions, `Ujian Mandiri: ${filterSubject}`, filterSubject);
                }}
                className="px-3.5 py-1.5 bg-[#1B3644] hover:bg-[#2A4D60] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-teal-300" />
                <span>Publikasikan Sebagai Ujian</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {filteredQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">
                      #{idx + 1} · {q.subject || 'Umum'}
                    </span>
                    <span className="text-[10px] text-slate-400 capitalize">· {q.type} · {q.points} Poin</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenEdit(q)}
                      className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Edit Soal"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteQuestion(q.id)}
                      className="p-1.5 text-rose-400 hover:text-rose-600 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      title="Hapus Soal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{q.question}</p>

                {q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className={`p-2 rounded-lg text-[11px] border ${
                          opt === q.correctAnswer
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold'
                            : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className="font-bold mr-1.5">{String.fromCharCode(65 + oIdx)}.</span>
                        {opt}
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-700 dark:text-slate-300">Pembahasan: </span>
                  {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Manual Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {editingQuestion ? 'Edit Butir Soal' : 'Tambah Soal Manual Baru'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pertanyaan / Soal</label>
                <textarea
                  rows={3}
                  required
                  value={formData.question}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pilihan A</label>
                  <input
                    type="text"
                    value={formData.optionA}
                    onChange={(e) => setFormData({ ...formData, optionA: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pilihan B</label>
                  <input
                    type="text"
                    value={formData.optionB}
                    onChange={(e) => setFormData({ ...formData, optionB: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pilihan C</label>
                  <input
                    type="text"
                    value={formData.optionC}
                    onChange={(e) => setFormData({ ...formData, optionC: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pilihan D</label>
                  <input
                    type="text"
                    value={formData.optionD}
                    onChange={(e) => setFormData({ ...formData, optionD: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kunci Jawaban yang Benar</label>
                <input
                  type="text"
                  required
                  placeholder="Ketik teks pilihan jawaban yang benar secara persis"
                  value={formData.correctAnswer}
                  onChange={(e) => setFormData({ ...formData, correctAnswer: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Pembahasan Soal</label>
                <textarea
                  rows={2}
                  value={formData.explanation}
                  onChange={(e) => setFormData({ ...formData, explanation: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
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
                  Simpan Soal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
