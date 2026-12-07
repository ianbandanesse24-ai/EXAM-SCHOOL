import React, { useState, useRef } from 'react';
import {
  Sparkles,
  FileText,
  Layers,
  CheckCircle,
  AlertTriangle,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  RotateCcw,
  BookOpen,
  FileUp,
  PenSquare,
  Image as ImageIcon,
  Wand2,
  Upload,
  Search
} from 'lucide-react';
import {
  Question,
  Exam,
  User,
  MasterClass,
  RemedialSession,
  CognitiveLevel,
  QuestionType
} from '../../types';

interface TeacherViewProps {
  currentUser: User;
  questions: Question[];
  onAddQuestion: (q: Question) => void;
  onUpdateQuestion: (q: Question) => void;
  onDeleteQuestion: (id: string) => void;
  exams: Exam[];
  onAddExam: (e: Exam) => void;
  masterClasses: MasterClass[];
  remedials: RemedialSession[];
  onAddRemedial: (r: RemedialSession) => void;
  activeTabKey?: string;
}

interface PdfDraftQuestion extends Question {
  needsIllustration?: boolean;
  illustrationHint?: string;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Pilihan Ganda',
  essay: 'Uraian / Esai',
  true_false: 'Benar / Salah',
  fill_blank: 'Isian Singkat',
  matching: 'Menjodohkan'
};

export const TeacherView: React.FC<TeacherViewProps> = ({
  currentUser,
  questions,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  exams,
  onAddExam,
  masterClasses,
  remedials,
  onAddRemedial,
  activeTabKey
}) => {
  const [activeTab, setActiveTab] = useState<
    'bank' | 'pdf_import' | 'manual' | 'ai_gen' | 'exams' | 'remedial'
  >('bank');

  React.useEffect(() => {
    if (activeTabKey === 'teacher_bank') setActiveTab('bank');
    else if (activeTabKey === 'teacher_pdf_import') setActiveTab('pdf_import');
    else if (activeTabKey === 'teacher_manual') setActiveTab('manual');
    else if (activeTabKey === 'teacher_ai_gen') setActiveTab('ai_gen');
    else if (activeTabKey === 'teacher_exams') setActiveTab('exams');
    else if (activeTabKey === 'teacher_remedial') setActiveTab('remedial');
    else if (activeTabKey === 'dashboard') setActiveTab('bank');
  }, [activeTabKey]);

  const [notification, setNotification] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setNotification({ type, text });
    if (type !== 'error') {
      setTimeout(() => setNotification(null), 5000);
    }
  };

  // Bank Soal Filter & Edit Modal
  const [bankSearch, setBankSearch] = useState('');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [editGeneratingImg, setEditGeneratingImg] = useState(false);

  // Manual Question Form
  const [mSubject, setMSubject] = useState('Matematika Peminatan');
  const [mTopic, setMTopic] = useState('Geometri & Trigonometri');
  const [mGrade, setMGrade] = useState('XII');
  const [mCognitive, setMCognitive] = useState<CognitiveLevel>('C3 (Menerapkan)');
  const [mDifficulty, setMDifficulty] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sedang');
  const [mType, setMType] = useState<QuestionType>('multiple_choice');
  const [mPoints, setMPoints] = useState<number>(10);
  const [mQuestionText, setMQuestionText] = useState('');
  const [mOptions, setMOptions] = useState<string[]>(['', '', '', '']);
  const [mCorrectAnswer, setMCorrectAnswer] = useState('');
  const [mExplanation, setMExplanation] = useState('');
  const [mImageUrl, setMImageUrl] = useState<string>('');
  const [mImageCaption, setMImageCaption] = useState<string>('');
  const [mImageUrlInput, setMImageUrlInput] = useState<string>('');
  const [mGeneratingImage, setMGeneratingImage] = useState(false);

  // PDF Upload & Extraction States
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfSubject, setPdfSubject] = useState('Matematika Peminatan');
  const [pdfGrade, setPdfGrade] = useState('XII');
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfDrafts, setPdfDrafts] = useState<PdfDraftQuestion[]>([]);
  const [generatingImageId, setGeneratingImageId] = useState<string | null>(null);

  // AI Generator Form
  const [subject, setSubject] = useState('Matematika Peminatan');
  const [topic, setTopic] = useState('Turunan Fungsi & Integral Vektor');
  const [grade, setGrade] = useState('XII');
  const [cognitiveLevel, setCognitiveLevel] = useState<CognitiveLevel>('C4 (Menganalisis)');
  const [difficulty, setDifficulty] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sulit');
  const [questionType, setQuestionType] = useState<QuestionType>('multiple_choice');
  const [count, setCount] = useState(5);
  const [aiDefaultPoints, setAiDefaultPoints] = useState(15);
  const [isGenerating, setIsGenerating] = useState(false);
  const [unapprovedAiQuestions, setUnapprovedAiQuestions] = useState<Question[]>([]);

  // Create Exam Form
  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  const [examTitle, setExamTitle] = useState('Ujian Akhir Semester: Matematika Peminatan');
  const [examDuration, setExamDuration] = useState(90);
  const [examPassingScore, setExamPassingScore] = useState(75);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [packageType, setPackageType] = useState<'Tunggal' | 'Paket A & B'>('Paket A & B');
  const [selectedClass, setSelectedClass] = useState(masterClasses[0]?.name || 'XII MIPA 1');
  const [selectedExamQuestionIds, setSelectedExamQuestionIds] = useState<string[]>([]);

  // Remedial Form
  const [showRemedialModal, setShowRemedialModal] = useState(false);
  const [remedialStudentName, setRemedialStudentName] = useState('Ahmad Fauzan');

  // Shared helper: Read an uploaded image file as Data URL
  const readImageFile = (file: File, onLoaded: (dataUrl: string) => void) => {
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Format file harus berupa gambar (PNG, JPG, WebP, atau SVG).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Ukuran gambar maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Shared helper: Request automatic educational diagram/image from backend
  const requestAutoQuestionImage = async (params: {
    questionText: string;
    subject?: string;
    topic?: string;
    hint?: string;
  }): Promise<{ imageUrl: string; caption: string } | null> => {
    if (!params.questionText.trim()) {
      showToast('error', 'Isi teks soal terlebih dahulu agar AI dapat membuat gambar yang sesuai soal.');
      return null;
    }
    const response = await fetch('/api/gemini/generate-question-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const data = await response.json();
    if (!response.ok || !data.success || !data.imageUrl) {
      throw new Error(data.error || 'Gagal membuat gambar otomatis untuk soal.');
    }
    return { imageUrl: data.imageUrl, caption: data.caption || '' };
  };

  // ===================== PDF PARSER HANDLERS =====================
  const handleSelectPdfFile = (file: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('error', 'Hanya file PDF (.pdf) yang dapat diunggah pada menu import PDF.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      showToast('error', 'Ukuran file PDF maksimal 18 MB.');
      return;
    }
    setPdfFile(file);
    setNotification(null);
  };

  const handleParsePdf = async () => {
    if (!pdfFile) {
      showToast('error', 'Pilih file soal PDF terlebih dahulu.');
      return;
    }
    setIsParsingPdf(true);
    setNotification(null);
    try {
      const base64Pdf = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file PDF dari perangkat.'));
        reader.readAsDataURL(pdfFile);
      });

      const response = await fetch('/api/gemini/parse-pdf-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pdfBase64: base64Pdf,
          fileName: pdfFile.name,
          subject: pdfSubject,
          grade: pdfGrade
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Gagal membaca naskah soal PDF.');
      }

      const extracted: PdfDraftQuestion[] = data.questions || [];
      setPdfDrafts(extracted);
      showToast(
        'success',
        `Berhasil membaca ${extracted.length} butir soal beserta kunci jawaban dan bobot poin dari "${pdfFile.name}".`
      );
    } catch (err: any) {
      showToast('error', err.message || 'Terjadi kesalahan saat mengekstrak file PDF.');
    } finally {
      setIsParsingPdf(false);
    }
  };

  const updatePdfDraft = (id: string, patch: Partial<PdfDraftQuestion>) => {
    setPdfDrafts((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const handleGenerateImageForDraft = async (
    draft: PdfDraftQuestion,
    isPdfList: boolean
  ) => {
    setGeneratingImageId(draft.id);
    try {
      const res = await requestAutoQuestionImage({
        questionText: draft.question,
        subject: draft.subject || subject,
        topic: draft.topic || topic,
        hint: draft.illustrationHint
      });
      if (res) {
        if (isPdfList) {
          updatePdfDraft(draft.id, { imageUrl: res.imageUrl, imageCaption: res.caption });
        } else {
          setUnapprovedAiQuestions((prev) =>
            prev.map((q) =>
              q.id === draft.id ? { ...q, imageUrl: res.imageUrl, imageCaption: res.caption } : q
            )
          );
        }
        showToast('success', 'Gambar ilustrasi otomatis berhasil dibuat mengikuti isi soal.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat gambar otomatis.');
    } finally {
      setGeneratingImageId(null);
    }
  };

  const handleApprovePdfDraft = (draft: PdfDraftQuestion) => {
    const { needsIllustration: _ni, illustrationHint: _ih, ...cleanQuestion } = draft;
    onAddQuestion({
      ...cleanQuestion,
      points: Math.max(1, Number(cleanQuestion.points) || 10),
      approvedByTeacher: true
    });
    setPdfDrafts((prev) => prev.filter((item) => item.id !== draft.id));
    showToast('success', 'Soal PDF beserta kunci jawaban, bobot poin, dan gambar masuk ke Bank Soal!');
  };

  const handleApproveAllPdfDrafts = () => {
    if (pdfDrafts.length === 0) return;
    pdfDrafts.forEach((draft) => {
      const { needsIllustration: _ni, illustrationHint: _ih, ...cleanQuestion } = draft;
      onAddQuestion({
        ...cleanQuestion,
        points: Math.max(1, Number(cleanQuestion.points) || 10),
        approvedByTeacher: true
      });
    });
    const total = pdfDrafts.length;
    setPdfDrafts([]);
    showToast('success', `${total} soal dari file PDF berhasil dimasukkan semua ke Bank Soal!`);
  };

  // ===================== MANUAL QUESTION HANDLERS =====================
  const handleManualGenerateImage = async () => {
    setMGeneratingImage(true);
    try {
      const res = await requestAutoQuestionImage({
        questionText: mQuestionText,
        subject: mSubject,
        topic: mTopic
      });
      if (res) {
        setMImageUrl(res.imageUrl);
        setMImageCaption(res.caption);
        showToast('success', 'Gambar diagram otomatis berhasil dibuat sesuai teks soal manual.');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat gambar otomatis.');
    } finally {
      setMGeneratingImage(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mQuestionText.trim()) {
      showToast('error', 'Teks pertanyaan wajib diisi.');
      return;
    }

    let finalOptions: string[] | undefined = undefined;
    let finalAnswer = mCorrectAnswer.trim();

    if (mType === 'multiple_choice') {
      finalOptions = mOptions.map((o) => o.trim()).filter(Boolean);
      if (finalOptions.length < 2) {
        showToast('error', 'Pilihan ganda minimal harus memiliki 2 opsi jawaban.');
        return;
      }
      if (!finalAnswer || !finalOptions.includes(finalAnswer)) {
        finalAnswer = finalOptions[0];
      }
    } else if (mType === 'true_false') {
      finalOptions = ['Benar', 'Salah'];
      if (finalAnswer !== 'Benar' && finalAnswer !== 'Salah') {
        finalAnswer = 'Benar';
      }
    } else if (!finalAnswer) {
      showToast('error', 'Kunci jawaban atau pedoman penskoran wajib diisi.');
      return;
    }

    const newQ: Question = {
      id: `q-man-${Date.now()}`,
      type: mType,
      question: mQuestionText.trim(),
      options: finalOptions,
      correctAnswer: finalAnswer,
      explanation: mExplanation.trim() || `Kunci jawaban: ${finalAnswer}`,
      points: Math.max(1, Number(mPoints) || 10),
      subject: mSubject.trim() || 'Umum',
      topic: mTopic.trim() || 'Materi Umum',
      grade: mGrade,
      cognitiveLevel: mCognitive,
      difficulty: mDifficulty,
      approvedByTeacher: true,
      imageUrl: mImageUrl || undefined,
      imageCaption: mImageUrl ? mImageCaption.trim() || undefined : undefined
    };

    onAddQuestion(newQ);
    // Reset form text & image
    setMQuestionText('');
    setMOptions(['', '', '', '']);
    setMCorrectAnswer('');
    setMExplanation('');
    setMImageUrl('');
    setMImageCaption('');
    setMImageUrlInput('');
    showToast('success', `Soal manual (${newQ.points} poin) berhasil disimpan ke Bank Soal!`);
    setActiveTab('bank');
  };

  // ===================== BANK SOAL EDIT HANDLERS =====================
  const handleEditGenerateImage = async () => {
    if (!editingQuestion) return;
    setEditGeneratingImg(true);
    try {
      const res = await requestAutoQuestionImage({
        questionText: editingQuestion.question,
        subject: editingQuestion.subject,
        topic: editingQuestion.topic
      });
      if (res) {
        setEditingQuestion({
          ...editingQuestion,
          imageUrl: res.imageUrl,
          imageCaption: res.caption
        });
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat gambar otomatis.');
    } finally {
      setEditGeneratingImg(false);
    }
  };

  const handleSaveEditedQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;
    onUpdateQuestion({
      ...editingQuestion,
      points: Math.max(1, Number(editingQuestion.points) || 10)
    });
    setEditingQuestion(null);
    showToast('success', 'Perubahan soal, bobot poin, dan gambar berhasil disimpan!');
  };

  // ===================== AI GENERATOR HANDLERS =====================
  const handleGenerateAI = async () => {
    setIsGenerating(true);
    setNotification(null);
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
          questionTypes: [questionType]
        })
      });

      const data = await response.json();
      if (data.success && data.questions?.length > 0) {
        const enriched: Question[] = data.questions.map((q: any) => ({
          ...q,
          points: Number(q.points) || aiDefaultPoints || 15,
          subject,
          topic,
          grade,
          difficulty,
          cognitiveLevel,
          approvedByTeacher: false,
          rubricCriteria: [
            'Langkah pengerjaan analitis (40%)',
            'Ketepatan formulasi konsep (40%)',
            'Penarikan kesimpulan akurat (20%)'
          ]
        }));
        setUnapprovedAiQuestions(enriched);
        showToast(
          'info',
          `Gemini AI menghasilkan ${enriched.length} butir draft soal. Tinjau, lengkapi gambar jika perlu, lalu setujui masuk Bank Soal.`
        );
      }
    } catch (err: any) {
      showToast('error', `Gagal menghasilkan soal: ${err.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApproveAiQuestion = (q: Question) => {
    onAddQuestion({ ...q, approvedByTeacher: true, points: Math.max(1, Number(q.points) || 10) });
    setUnapprovedAiQuestions((prev) => prev.filter((item) => item.id !== q.id));
    showToast('success', 'Soal AI terverifikasi dan disetujui masuk ke Bank Soal Guru!');
  };

  // ===================== EXAM & REMEDIAL HANDLERS =====================
  const openCreateExamModal = () => {
    setSelectedExamQuestionIds(questions.slice(0, Math.min(10, questions.length)).map((q) => q.id));
    setShowCreateExamModal(true);
  };

  const handleCreateExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenQuestions =
      selectedExamQuestionIds.length > 0
        ? questions.filter((q) => selectedExamQuestionIds.includes(q.id))
        : questions.slice(0, 5);

    const newExam: Exam = {
      id: `exam-${Date.now()}`,
      title: examTitle,
      subject,
      grade,
      targetClasses: [selectedClass],
      durationMinutes: examDuration,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000).toISOString(),
      teacherId: currentUser.id,
      teacherName: currentUser.name,
      questions: chosenQuestions,
      status: 'pending_approval',
      antiCheatLevel: 'strict',
      token: `EXAM-${Math.floor(1000 + Math.random() * 9000)}`,
      enrolledStudentsCount: 36,
      passingScore: examPassingScore,
      shuffleQuestions,
      shuffleOptions,
      packageType,
      approvedByAdmin: false,
      allowReviewAfterExam: true,
      schoolId: currentUser.schoolId
    };

    onAddExam(newExam);
    setShowCreateExamModal(false);
    showToast(
      'success',
      `Ujian "${newExam.title}" (${chosenQuestions.length} soal) berhasil diajukan ke Admin Sekolah.`
    );
  };

  const handleCreateRemedial = (e: React.FormEvent) => {
    e.preventDefault();
    const newRem: RemedialSession = {
      id: `rem-${Date.now()}`,
      examId: exams[0]?.id || 'exam-1',
      examTitle: `Sesi Remedial: ${subject}`,
      studentIds: ['student-2'],
      studentNames: [remedialStudentName],
      durationMinutes: 45,
      token: `REM-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'scheduled'
    };
    onAddRemedial(newRem);
    setShowRemedialModal(false);
    showToast(
      'success',
      `Sesi ujian susulan/remedial untuk ${remedialStudentName} dibuka dengan token ${newRem.token}!`
    );
  };

  const filteredQuestions = questions.filter((q) => {
    if (!bankSearch.trim()) return true;
    const kw = bankSearch.toLowerCase();
    return (
      q.question.toLowerCase().includes(kw) ||
      (q.subject || '').toLowerCase().includes(kw) ||
      (q.topic || '').toLowerCase().includes(kw)
    );
  });

  const totalBankPoints = questions.reduce((sum, q) => sum + (q.points || 0), 0);
  const totalPdfPoints = pdfDrafts.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Teacher Portal Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
            Portal Guru & Pengajar · {currentUser.name}
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
            Manajemen Soal PDF, Manual, Gambar Otomatis, & Ujian
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload soal PDF (ekstrak soal, kunci, & bobot poin), buat soal manual, tambahkan gambar AI atau upload sendiri.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setActiveTab('bank')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'bank'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Bank Soal ({questions.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('pdf_import')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'pdf_import'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <FileUp className="w-3.5 h-3.5 text-teal-500" />
            <span>Upload PDF {pdfDrafts.length > 0 ? `(${pdfDrafts.length})` : ''}</span>
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'manual'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>Buat Manual</span>
          </button>
          <button
            onClick={() => setActiveTab('ai_gen')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ai_gen'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-400" />
            <span>AI Generator</span>
          </button>
          <button
            onClick={() => setActiveTab('exams')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'exams'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Ujian ({exams.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('remedial')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'remedial'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Remedial ({remedials.length})</span>
          </button>
        </div>
      </div>

      {notification && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium border flex items-center justify-between animate-fadeIn ${
            notification.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
              : notification.type === 'info'
              ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800'
              : 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 text-teal-600 shrink-0" />
            )}
            <span>{notification.text}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: Bank Soal Guru (dengan Bobot Poin, Gambar, Edit & Hapus) */}
      {activeTab === 'bank' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Bank Soal Terverifikasi ({questions.length} Soal · Total {totalBankPoints} Poin)
              </h3>
              <p className="text-xs text-slate-400">
                Kelola soal hasil upload PDF, input manual, maupun AI lengkap dengan bobot poin dan gambar soal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Cari soal / mapel..."
                  className="pl-8 pr-3 py-1.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl text-xs w-48"
                />
              </div>
              <button
                onClick={() => setActiveTab('pdf_import')}
                className="px-3 py-1.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload PDF</span>
              </button>
              <button
                onClick={() => setActiveTab('manual')}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <PenSquare className="w-3.5 h-3.5" />
                <span>Buat Manual</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {filteredQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                      #{idx + 1} · {q.subject || 'Umum'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                      {q.cognitiveLevel || 'C3 (Menerapkan)'}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {QUESTION_TYPE_LABELS[q.type]}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                      Bobot: {q.points} Poin
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setEditingQuestion({ ...q })}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit / Gambar</span>
                    </button>
                    <button
                      onClick={() => onDeleteQuestion(q.id)}
                      className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-300 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold text-slate-900 dark:text-white leading-relaxed whitespace-pre-line">
                  {q.question}
                </p>

                {q.imageUrl && (
                  <div className="p-3 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200/80 dark:border-slate-700 inline-block max-w-md">
                    <img
                      src={q.imageUrl}
                      alt={q.imageCaption || 'Gambar Soal'}
                      className="max-h-52 w-auto rounded-lg object-contain bg-white"
                    />
                    {q.imageCaption && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
                        {q.imageCaption}
                      </p>
                    )}
                  </div>
                )}

                {q.options && q.options.length > 0 && (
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

                <div className="p-2.5 bg-slate-50 dark:bg-[#1E3340] rounded-lg text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                  {(!q.options || q.options.length === 0) && (
                    <p>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">Kunci Jawaban: </span>
                      {q.correctAnswer}
                    </p>
                  )}
                  <p>
                    <span className="font-bold text-slate-800 dark:text-slate-200">Pembahasan: </span>
                    {q.explanation}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Upload & Ekstrak File Soal PDF */}
      {activeTab === 'pdf_import' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Upload Panel */}
            <div className="lg:col-span-5 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
                <FileUp className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Upload Naskah Soal PDF
                </h3>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Unggah file PDF soal ujian (beserta kunci & bobot nilai bila ada). Aplikasi membaca seluruh butir soal, opsi jawaban, kunci jawaban, dan bobot/poin secara otomatis.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mata Pelajaran Default
                  </label>
                  <input
                    type="text"
                    value={pdfSubject}
                    onChange={(e) => setPdfSubject(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tingkat Kelas
                  </label>
                  <select
                    value={pdfGrade}
                    onChange={(e) => setPdfGrade(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                    <option value="IX">Kelas IX</option>
                  </select>
                </div>
              </div>

              {/* File Picker Dropzone */}
              <div
                onClick={() => pdfInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0] || null;
                  handleSelectPdfFile(dropped);
                }}
                className="border-2 border-dashed border-teal-300 dark:border-teal-800 hover:border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 rounded-2xl p-6 text-center cursor-pointer transition-colors space-y-2"
              >
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleSelectPdfFile(e.target.files?.[0] || null)}
                />
                <div className="w-11 h-11 rounded-2xl bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                {pdfFile ? (
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{pdfFile.name}</p>
                    <p className="text-[11px] text-teal-600 dark:text-teal-300">
                      {(pdfFile.size / 1024).toFixed(1)} KB · Klik untuk mengganti file PDF
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Klik atau seret file soal (.PDF) ke sini
                    </p>
                    <p className="text-[11px] text-slate-400">Maksimal 18 MB · Pilihan Ganda, Uraian, & Kunci</p>
                  </div>
                )}
              </div>

              <button
                onClick={handleParsePdf}
                disabled={isParsingPdf || !pdfFile}
                className="w-full py-2.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isParsingPdf ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Membaca Soal, Kunci, & Bobot PDF...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-400" />
                    <span>Baca & Ekstrak Semua Soal PDF</span>
                  </>
                )}
              </button>
            </div>

            {/* Extracted PDF Questions Review */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Hasil Ekstraksi PDF ({pdfDrafts.length} Soal · Total {totalPdfPoints} Poin)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Periksa soal, edit bobot poin atau kunci jawaban, lalu buat gambar otomatis / upload gambar sendiri.
                  </p>
                </div>

                {pdfDrafts.length > 0 && (
                  <button
                    onClick={handleApproveAllPdfDrafts}
                    className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Setujui Semua ({pdfDrafts.length}) ke Bank Soal</span>
                  </button>
                )}
              </div>

              {pdfDrafts.length === 0 ? (
                <div className="p-10 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                  <FileUp className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">
                    Belum ada hasil ekstraksi PDF.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Unggah file PDF soal ujian di panel kiri, lalu klik "Baca & Ekstrak Semua Soal PDF".
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pdfDrafts.map((draft, idx) => (
                    <div
                      key={draft.id}
                      className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-teal-200 dark:border-teal-800/80 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                            Soal PDF #{idx + 1}
                          </span>
                          <select
                            value={draft.type}
                            onChange={(e) =>
                              updatePdfDraft(draft.id, { type: e.target.value as QuestionType })
                            }
                            className="bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                          >
                            <option value="multiple_choice">Pilihan Ganda</option>
                            <option value="essay">Uraian / Esai</option>
                            <option value="true_false">Benar / Salah</option>
                            <option value="fill_blank">Isian Singkat</option>
                          </select>
                          <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-0.5">
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                              Bobot Poin:
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={draft.points}
                              onChange={(e) =>
                                updatePdfDraft(draft.id, { points: Number(e.target.value) || 1 })
                              }
                              className="w-12 bg-transparent text-[11px] font-bold text-amber-800 dark:text-amber-200 text-center outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleApprovePdfDraft(draft)}
                            className="px-3 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Setujui</span>
                          </button>
                          <button
                            onClick={() =>
                              setPdfDrafts((prev) => prev.filter((item) => item.id !== draft.id))
                            }
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                            title="Hapus draft ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Teks Soal</label>
                        <textarea
                          rows={2}
                          value={draft.question}
                          onChange={(e) => updatePdfDraft(draft.id, { question: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-medium"
                        />
                      </div>

                      {/* Image Controls for Extracted PDF Question */}
                      <div className="p-3 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                            <span>Gambar Soal</span>
                            {draft.needsIllustration && !draft.imageUrl && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                Soal merujuk gambar/diagram
                              </span>
                            )}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleGenerateImageForDraft(draft, true)}
                              disabled={generatingImageId === draft.id}
                              className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Wand2 className="w-3 h-3" />
                              <span>
                                {generatingImageId === draft.id
                                  ? 'Membuat Gambar...'
                                  : 'Buat Gambar Otomatis'}
                              </span>
                            </button>

                            <label className="px-2.5 py-1 bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-600 hover:bg-slate-100 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>Upload Gambar</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    readImageFile(f, (dataUrl) =>
                                      updatePdfDraft(draft.id, {
                                        imageUrl: dataUrl,
                                        imageCaption: f.name
                                      })
                                    );
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {draft.imageUrl && (
                          <div className="flex flex-col sm:flex-row sm:items-start gap-3 pt-1">
                            <img
                              src={draft.imageUrl}
                              alt={draft.imageCaption || 'Preview'}
                              className="max-h-36 rounded-lg border border-slate-200 bg-white object-contain"
                            />
                            <div className="flex-1 space-y-2">
                              <input
                                type="text"
                                value={draft.imageCaption || ''}
                                onChange={(e) =>
                                  updatePdfDraft(draft.id, { imageCaption: e.target.value })
                                }
                                placeholder="Keterangan gambar (opsional)"
                                className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updatePdfDraft(draft.id, { imageUrl: undefined, imageCaption: undefined })
                                }
                                className="text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                              >
                                Hapus Gambar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Options & Correct Answer */}
                      {draft.options && draft.options.length > 0 ? (
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-500">
                            Opsi Jawaban (klik "Kunci" untuk memilih jawaban benar)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {draft.options.map((opt, oIdx) => {
                              const isCorrect = opt === draft.correctAnswer;
                              return (
                                <div
                                  key={oIdx}
                                  className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${
                                    isCorrect
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                                      : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span className="text-[11px] font-bold px-1.5">
                                    {String.fromCharCode(65 + oIdx)}.
                                  </span>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const nextVal = e.target.value;
                                      const updatedOpts = [...(draft.options || [])];
                                      const wasCorrect = draft.correctAnswer === opt;
                                      updatedOpts[oIdx] = nextVal;
                                      updatePdfDraft(draft.id, {
                                        options: updatedOpts,
                                        ...(wasCorrect ? { correctAnswer: nextVal } : {})
                                      });
                                    }}
                                    className="flex-1 bg-transparent text-[11px] outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => updatePdfDraft(draft.id, { correctAnswer: opt })}
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                      isCorrect
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {isCorrect ? '✓ Kunci' : 'Pilih'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">
                            Kunci Jawaban / Pedoman Penskoran
                          </label>
                          <textarea
                            rows={2}
                            value={draft.correctAnswer}
                            onChange={(e) =>
                              updatePdfDraft(draft.id, { correctAnswer: e.target.value })
                            }
                            className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-[11px]"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Pembahasan</label>
                        <input
                          type="text"
                          value={draft.explanation}
                          onChange={(e) => updatePdfDraft(draft.id, { explanation: e.target.value })}
                          className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Buat Soal Manual + Gambar Otomatis / Upload Sendiri */}
      {activeTab === 'manual' && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5 max-w-4xl"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <PenSquare className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Buat Soal Ujian Manual
              </h3>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
              Bobot Soal: {mPoints} Poin
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={mSubject}
                onChange={(e) => setMSubject(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Topik / Bab</label>
              <input
                type="text"
                value={mTopic}
                onChange={(e) => setMTopic(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Jenis Soal</label>
              <select
                value={mType}
                onChange={(e) => {
                  const next = e.target.value as QuestionType;
                  setMType(next);
                  if (next === 'true_false') {
                    setMCorrectAnswer('Benar');
                  }
                }}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              >
                <option value="multiple_choice">Pilihan Ganda</option>
                <option value="essay">Uraian / Esai</option>
                <option value="true_false">Benar / Salah</option>
                <option value="fill_blank">Isian Singkat</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Bobot / Poin Soal</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={mPoints}
                onChange={(e) => setMPoints(Number(e.target.value) || 1)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Kelas</label>
              <select
                value={mGrade}
                onChange={(e) => setMGrade(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              >
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
                <option value="IX">Kelas IX</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Level Kognitif Bloom</label>
              <select
                value={mCognitive}
                onChange={(e) => setMCognitive(e.target.value as CognitiveLevel)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              >
                <option value="C1 (Mengingat)">C1 (Mengingat)</option>
                <option value="C2 (Memahami)">C2 (Memahami)</option>
                <option value="C3 (Menerapkan)">C3 (Menerapkan)</option>
                <option value="C4 (Menganalisis)">C4 (Menganalisis)</option>
                <option value="C5 (Mengevaluasi)">C5 (Mengevaluasi)</option>
                <option value="C6 (Mencipta)">C6 (Mencipta)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tingkat Kesulitan</label>
              <select
                value={mDifficulty}
                onChange={(e) => setMDifficulty(e.target.value as 'Mudah' | 'Sedang' | 'Sulit')}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              >
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sulit">Sulit</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Teks Pertanyaan</label>
            <textarea
              rows={3}
              required
              value={mQuestionText}
              onChange={(e) => setMQuestionText(e.target.value)}
              placeholder="Contoh: Perhatikan segitiga siku-siku ABC dengan panjang sisi AB = 6 cm dan BC = 8 cm. Hitunglah panjang sisi miring AC!"
              className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs"
            />
          </div>

          {/* Question Illustration Section (Auto AI OR Manual Upload) */}
          <div className="p-4 bg-slate-50 dark:bg-[#13242E] rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-teal-600" />
                  <span>Gambar Soal (Buat Otomatis Mengikuti Soal atau Upload Sendiri)</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Buat diagram/ilustrasi otomatis sesuai teks pertanyaan di atas, atau unggah gambar soal milik Anda.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualGenerateImage}
                  disabled={mGeneratingImage}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>
                    {mGeneratingImage ? 'Membuat Gambar...' : 'Buat Gambar Otomatis (AI)'}
                  </span>
                </button>

                <label className="px-3 py-1.5 bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-600 hover:bg-slate-100 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Gambar Sendiri</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        readImageFile(f, (dataUrl) => {
                          setMImageUrl(dataUrl);
                          setMImageCaption(f.name);
                        });
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="url"
                value={mImageUrlInput}
                onChange={(e) => setMImageUrlInput(e.target.value)}
                placeholder="Atau tempel URL gambar soal (https://...)"
                className="flex-1 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (mImageUrlInput.trim()) {
                    setMImageUrl(mImageUrlInput.trim());
                  }
                }}
                className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Pakai URL
              </button>
            </div>

            {mImageUrl && (
              <div className="flex flex-col sm:flex-row items-start gap-4 pt-2 border-t border-slate-200 dark:border-slate-700">
                <img
                  src={mImageUrl}
                  alt={mImageCaption || 'Preview Gambar Soal'}
                  className="max-h-48 rounded-xl border border-slate-200 bg-white object-contain p-1"
                />
                <div className="flex-1 space-y-2 w-full">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Keterangan Gambar
                  </label>
                  <input
                    type="text"
                    value={mImageCaption}
                    onChange={(e) => setMImageCaption(e.target.value)}
                    placeholder="Contoh: Gambar 1. Diagram Segitiga ABC"
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMImageUrl('');
                      setMImageCaption('');
                    }}
                    className="px-3 py-1 bg-rose-50 dark:bg-rose-950/40 text-rose-600 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Hapus Gambar
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Dynamic Options / Answer Key */}
          {mType === 'multiple_choice' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Opsi Pilihan Ganda & Kunci Jawaban</label>
                {mOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setMOptions((prev) => [...prev, ''])}
                    className="text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
                  >
                    + Tambah Opsi E
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {mOptions.map((opt, idx) => {
                  const isCorrect = opt.trim() !== '' && opt === mCorrectAnswer;
                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-2 p-2 rounded-xl border ${
                        isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                          : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-bold px-1.5">{String.fromCharCode(65 + idx)}.</span>
                      <input
                        type="text"
                        required={idx < 2}
                        value={opt}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setMOptions((prev) => prev.map((o, i) => (i === idx ? nextVal : o)));
                          if (mCorrectAnswer === opt) {
                            setMCorrectAnswer(nextVal);
                          }
                        }}
                        placeholder={`Opsi ${String.fromCharCode(65 + idx)}`}
                        className="flex-1 bg-transparent text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (opt.trim()) setMCorrectAnswer(opt);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          isCorrect
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isCorrect ? '✓ Kunci' : 'Jadikan Kunci'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mType === 'true_false' && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">Kunci Jawaban Benar / Salah</label>
              <div className="flex gap-2">
                {['Benar', 'Salah'].map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setMCorrectAnswer(choice)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      mCorrectAnswer === choice
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(mType === 'essay' || mType === 'fill_blank') && (
            <div>
              <label className="block text-xs font-semibold mb-1">
                Kunci Jawaban / Pedoman Penskoran
              </label>
              <textarea
                rows={2}
                required
                value={mCorrectAnswer}
                onChange={(e) => setMCorrectAnswer(e.target.value)}
                placeholder="Tuliskan jawaban benar atau rubrik poin uraian..."
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Pembahasan Soal (Opsional)</label>
            <textarea
              rows={2}
              value={mExplanation}
              onChange={(e) => setMExplanation(e.target.value)}
              placeholder="Langkah penyelesaian untuk ditampilkan pada review hasil..."
              className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Simpan Soal ke Bank Soal</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: AI Question Generator dengan Mandatory Guru Approval */}
      {activeTab === 'ai_gen' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
              <Sparkles className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Parameter Soal Gemini AI</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mata Pelajaran
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Topik / Kompetensi Dasar (KD)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="misal: Integral Tentu dan Luas Daerah"
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tingkat Taksonomi Bloom
                </label>
                <select
                  value={cognitiveLevel}
                  onChange={(e) => setCognitiveLevel(e.target.value as CognitiveLevel)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                >
                  <option value="C1 (Mengingat)">C1 (Mengingat)</option>
                  <option value="C2 (Memahami)">C2 (Memahami)</option>
                  <option value="C3 (Menerapkan)">C3 (Menerapkan)</option>
                  <option value="C4 (Menganalisis)">C4 (Menganalisis)</option>
                  <option value="C5 (Mengevaluasi)">C5 (Mengevaluasi)</option>
                  <option value="C6 (Mencipta)">C6 (Mencipta)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Jenis Soal
                </label>
                <select
                  value={questionType}
                  onChange={(e) => setQuestionType(e.target.value as QuestionType)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                >
                  <option value="multiple_choice">Pilihan Ganda</option>
                  <option value="essay">Uraian / Esai (Rubrik)</option>
                  <option value="true_false">Benar / Salah</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Kesulitan</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'Mudah' | 'Sedang' | 'Sulit')}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                >
                  <option value="Mudah">Mudah</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Sulit">Sulit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value) || 5)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Bobot Poin</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={aiDefaultPoints}
                  onChange={(e) => setAiDefaultPoints(Number(e.target.value) || 10)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs"
                />
              </div>
            </div>

            <button
              onClick={handleGenerateAI}
              disabled={isGenerating}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Menyusun Soal & Rubrik Penilaian...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Draf Soal dengan AI</span>
                </>
              )}
            </button>
          </div>

          {/* Draf AI Pending Guru Review */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Draf Soal AI Menunggu Verifikasi Guru ({unapprovedAiQuestions.length})
              </h3>
              <span className="text-[10px] text-amber-600 font-bold bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                Wajib Ditinjau Sebelum Masuk Bank Soal
              </span>
            </div>

            {unapprovedAiQuestions.length === 0 ? (
              <div className="p-8 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  Belum ada draf soal yang dihasilkan. Klik tombol generate di samping.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {unapprovedAiQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="p-4 bg-white dark:bg-[#1A2E3B] rounded-xl border border-teal-300 dark:border-teal-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-teal-600">
                          {q.cognitiveLevel} · {QUESTION_TYPE_LABELS[q.type]}
                        </span>
                        <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                          <span className="text-[10px] font-bold text-amber-700">Poin:</span>
                          <input
                            type="number"
                            min={1}
                            value={q.points}
                            onChange={(e) =>
                              setUnapprovedAiQuestions((prev) =>
                                prev.map((item) =>
                                  item.id === q.id
                                    ? { ...item, points: Number(e.target.value) || 1 }
                                    : item
                                )
                              )
                            }
                            className="w-10 bg-transparent text-[10px] font-bold text-center outline-none"
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => handleApproveAiQuestion(q)}
                        className="px-3 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Setujui Masuk Bank Soal</span>
                      </button>
                    </div>

                    <p className="text-xs font-semibold text-slate-900 dark:text-white">{q.question}</p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleGenerateImageForDraft(q, false)}
                        disabled={generatingImageId === q.id}
                        className="px-2.5 py-1 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>
                          {generatingImageId === q.id ? 'Membuat...' : 'Buat Gambar Otomatis'}
                        </span>
                      </button>
                      <label className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                        <Upload className="w-3 h-3" />
                        <span>Upload Gambar</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readImageFile(f, (dataUrl) =>
                                setUnapprovedAiQuestions((prev) =>
                                  prev.map((item) =>
                                    item.id === q.id
                                      ? { ...item, imageUrl: dataUrl, imageCaption: f.name }
                                      : item
                                  )
                                )
                              );
                            }
                          }}
                        />
                      </label>
                    </div>

                    {q.imageUrl && (
                      <img
                        src={q.imageUrl}
                        alt={q.imageCaption || 'Ilustrasi Soal AI'}
                        className="max-h-40 rounded-lg border border-slate-200 bg-white object-contain"
                      />
                    )}

                    {q.options && (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {q.options.map((opt, i) => (
                          <div
                            key={i}
                            className={`p-2 rounded-lg border ${
                              opt === q.correctAnswer
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold'
                                : 'bg-slate-50 dark:bg-[#1E3340] dark:border-slate-700'
                            }`}
                          >
                            {opt}
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold">Pembahasan: </span>
                      {q.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Buat Ujian & Ajukan ke Admin Sekolah */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Jadwal Ujian Kelas Anda</h3>
            <button
              onClick={openCreateExamModal}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Susun Ujian Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exams.map((ex) => (
              <div
                key={ex.id}
                className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                    {ex.subject} · {ex.grade} · {ex.questions.length} Soal
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      ex.approvedByAdmin ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {ex.approvedByAdmin ? '✓ Disetujui Admin Sekolah' : '⏳ Menunggu Persetujuan Admin'}
                  </span>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{ex.title}</h4>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>KKM: {ex.passingScore || 75}</span>
                  <span>Acak Soal: {ex.shuffleQuestions ? 'Ya' : 'Tidak'}</span>
                  <span>Paket: {ex.packageType || 'Paket A & B'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: Remedial & Ujian Susulan */}
      {activeTab === 'remedial' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Sesi Ujian Remedial & Susulan</h3>
              <p className="text-xs text-slate-400">
                Buka akses khusus bagi siswa yang nilainya di bawah KKM atau izin berhalangan.
              </p>
            </div>
            <button
              onClick={() => setShowRemedialModal(true)}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buka Sesi Remedial</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {remedials.map((r) => (
              <div
                key={r.id}
                className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2"
              >
                <span className="text-[10px] font-bold text-teal-600 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded">
                  Token Remedial: {r.token}
                </span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1">{r.examTitle}</h4>
                <p className="text-xs text-slate-500">
                  Peserta Terdaftar:{' '}
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {r.studentNames.join(', ')}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">Durasi Khusus: {r.durationMinutes} Menit</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Edit Soal & Gambar di Bank Soal */}
      {editingQuestion && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Edit Butir Soal, Bobot Poin, & Gambar
              </h3>
              <button
                onClick={() => setEditingQuestion(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedQuestion} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Mata Pelajaran</label>
                  <input
                    type="text"
                    value={editingQuestion.subject || ''}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, subject: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Bobot Poin</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingQuestion.points}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        points: Number(e.target.value) || 1
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Level Kognitif</label>
                  <select
                    value={editingQuestion.cognitiveLevel || 'C3 (Menerapkan)'}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        cognitiveLevel: e.target.value as CognitiveLevel
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    <option value="C1 (Mengingat)">C1 (Mengingat)</option>
                    <option value="C2 (Memahami)">C2 (Memahami)</option>
                    <option value="C3 (Menerapkan)">C3 (Menerapkan)</option>
                    <option value="C4 (Menganalisis)">C4 (Menganalisis)</option>
                    <option value="C5 (Mengevaluasi)">C5 (Mengevaluasi)</option>
                    <option value="C6 (Mencipta)">C6 (Mencipta)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Teks Pertanyaan</label>
                <textarea
                  rows={3}
                  required
                  value={editingQuestion.question}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, question: e.target.value })
                  }
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2.5"
                />
              </div>

              {/* Image Editor inside Modal */}
              <div className="p-3 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Gambar Soal</span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={handleEditGenerateImage}
                      disabled={editGeneratingImg}
                      className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>{editGeneratingImg ? 'Membuat...' : 'Buat Gambar Otomatis'}</span>
                    </button>
                    <label className="px-2.5 py-1 bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-600 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Upload Gambar</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            readImageFile(f, (dataUrl) =>
                              setEditingQuestion((prev) =>
                                prev ? { ...prev, imageUrl: dataUrl, imageCaption: f.name } : prev
                              )
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {editingQuestion.imageUrl && (
                  <div className="flex items-start gap-3">
                    <img
                      src={editingQuestion.imageUrl}
                      alt="Preview"
                      className="max-h-36 rounded-lg border bg-white object-contain"
                    />
                    <div className="flex-1 space-y-1.5">
                      <input
                        type="text"
                        value={editingQuestion.imageCaption || ''}
                        onChange={(e) =>
                          setEditingQuestion({ ...editingQuestion, imageCaption: e.target.value })
                        }
                        placeholder="Keterangan gambar"
                        className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingQuestion({
                            ...editingQuestion,
                            imageUrl: undefined,
                            imageCaption: undefined
                          })
                        }
                        className="text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                      >
                        Hapus Gambar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {editingQuestion.options && editingQuestion.options.length > 0 ? (
                <div className="space-y-1.5">
                  <label className="block font-semibold">Opsi & Kunci Jawaban</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {editingQuestion.options.map((opt, idx) => {
                      const isCorrect = opt === editingQuestion.correctAnswer;
                      return (
                        <div
                          key={idx}
                          className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${
                            isCorrect
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                              : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              const nextOpts = [...(editingQuestion.options || [])];
                              const wasCorrect = editingQuestion.correctAnswer === opt;
                              nextOpts[idx] = nextVal;
                              setEditingQuestion({
                                ...editingQuestion,
                                options: nextOpts,
                                ...(wasCorrect ? { correctAnswer: nextVal } : {})
                              });
                            }}
                            className="flex-1 bg-transparent text-[11px] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingQuestion({ ...editingQuestion, correctAnswer: opt })
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700'
                            }`}
                          >
                            {isCorrect ? '✓ Kunci' : 'Pilih'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">Kunci Jawaban</label>
                  <textarea
                    rows={2}
                    value={editingQuestion.correctAnswer}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, correctAnswer: e.target.value })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Pembahasan</label>
                <textarea
                  rows={2}
                  value={editingQuestion.explanation}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, explanation: e.target.value })
                  }
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingQuestion(null)}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Buat Ujian */}
      {showCreateExamModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Susun & Ajukan Ujian Baru</h3>
            <form onSubmit={handleCreateExamSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Judul Ujian</label>
                <input
                  type="text"
                  required
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    value={examDuration}
                    onChange={(e) => setExamDuration(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nilai KKM</label>
                  <input
                    type="number"
                    value={examPassingScore}
                    onChange={(e) => setExamPassingScore(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Kelas Peserta</label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    {masterClasses.length > 0 ? (
                      masterClasses.map((cls) => (
                        <option key={cls.id} value={cls.name}>
                          {cls.name}
                        </option>
                      ))
                    ) : (
                      <option value="XII MIPA 1">XII MIPA 1</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Paket Anti-Nyontek</label>
                  <select
                    value={packageType}
                    onChange={(e) => setPackageType(e.target.value as 'Tunggal' | 'Paket A & B')}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                  >
                    <option value="Paket A & B">Paket A & B (Acak opsi & urutan)</option>
                    <option value="Tunggal">Paket Tunggal</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                  />
                  <span>Acak Urutan Soal</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleOptions}
                    onChange={(e) => setShuffleOptions(e.target.checked)}
                  />
                  <span>Acak Opsi Jawaban</span>
                </label>
              </div>

              {/* Select Questions from Bank */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Pilih Soal dari Bank ({selectedExamQuestionIds.length} terpilih)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedExamQuestionIds(
                        selectedExamQuestionIds.length === questions.length
                          ? []
                          : questions.map((q) => q.id)
                      )
                    }
                    className="text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
                  >
                    {selectedExamQuestionIds.length === questions.length
                      ? 'Kosongkan'
                      : 'Pilih Semua'}
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5 p-2 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200 dark:border-slate-700">
                  {questions.map((q, idx) => {
                    const checked = selectedExamQuestionIds.includes(q.id);
                    return (
                      <label
                        key={q.id}
                        className="flex items-start gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#1E3340] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedExamQuestionIds((prev) => [...prev, q.id]);
                            } else {
                              setSelectedExamQuestionIds((prev) =>
                                prev.filter((id) => id !== q.id)
                              );
                            }
                          }}
                          className="mt-0.5"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-medium truncate">
                            #{idx + 1} · {q.question}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {q.subject || 'Umum'} · {q.points} Poin{q.imageUrl ? ' · 🖼 Bergambar' : ''}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateExamModal(false)}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold cursor-pointer"
                >
                  Ajukan ke Admin Sekolah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Buka Remedial */}
      {showRemedialModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Buka Sesi Remedial Siswa</h3>
            <form onSubmit={handleCreateRemedial} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Pilih Siswa Remedial</label>
                <select
                  value={remedialStudentName}
                  onChange={(e) => setRemedialStudentName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border rounded-lg p-2"
                >
                  <option value="Ahmad Fauzan">Ahmad Fauzan (Nilai: 70 / KKM 75)</option>
                  <option value="Budi Santoso">Budi Santoso (Susulan Sakit)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRemedialModal(false)}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-teal-600 text-white rounded-lg font-bold cursor-pointer"
                >
                  Buka Akses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
