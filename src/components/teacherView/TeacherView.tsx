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
  Search,
  Database,
  Terminal,
  Download,
  Eye,
  Scale,
  AlertCircle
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
import { safeParseResponseJson } from '../../utils/safeFetchJson';
import {
  RichContentRenderer,
  ImageLightbox,
  ZoomableQuestionImage
} from '../RichContentRenderer';
import {
  renderQuestionFilePages,
  isImageQuestionFile,
  isPdfQuestionFile
} from '../../utils/pdfClientRenderer';

interface TeacherViewProps {
  currentUser: User;
  questions: Question[];
  onAddQuestion: (q: Question) => void;
  onAddQuestionsBulk?: (qs: Question[]) => void;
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
  previewMode?: 'split' | 'preview' | 'edit';
}

const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;
const hasInlineImageInHtml = (richHtml?: string, imgSrc?: string): boolean =>
  Boolean(richHtml && imgSrc && richHtml.includes(imgSrc));

const DIFFICULTY_WEIGHT_FACTORS: Record<'Mudah' | 'Sedang' | 'Sulit', number> = {
  Mudah: 1,
  Sedang: 2,
  Sulit: 3
};

const DIFFICULTY_BADGE_CLASSES: Record<'Mudah' | 'Sedang' | 'Sulit', string> = {
  Mudah: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
  Sedang: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700',
  Sulit: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
};

const MATH_SYMBOL_SNIPPETS: Array<{ label: string; insert: string; title: string }> = [
  { label: 'x²', insert: 'x²', title: 'Pangkat kuadrat' },
  { label: 'x³', insert: 'x³', title: 'Pangkat tiga' },
  { label: 'xⁿ', insert: 'xⁿ', title: 'Bilangan berpangkat n' },
  { label: '10⁻⁵', insert: '10⁻⁵', title: 'Pangkat negatif' },
  { label: 'x₁', insert: 'x₁', title: 'Indeks / subskrip' },
  { label: '√', insert: '√(x)', title: 'Akar kuadrat' },
  { label: '∛', insert: '∛(x)', title: 'Akar pangkat tiga' },
  { label: '(a+b)/c', insert: '(a + b)/c', title: 'Pecahan dengan tanda kurung' },
  { label: '×', insert: '×', title: 'Kali' },
  { label: '÷', insert: '÷', title: 'Bagi' },
  { label: '±', insert: '±', title: 'Plus-minus' },
  { label: '−', insert: '−', title: 'Minus' },
  { label: '≤', insert: '≤', title: 'Kurang dari sama dengan' },
  { label: '≥', insert: '≥', title: 'Lebih dari sama dengan' },
  { label: '≠', insert: '≠', title: 'Tidak sama dengan' },
  { label: '≈', insert: '≈', title: 'Kira-kira sama dengan' },
  { label: '°', insert: '°', title: 'Derajat' },
  { label: 'π', insert: 'π', title: 'Pi' },
  { label: 'θ', insert: 'θ', title: 'Teta' },
  { label: 'α', insert: 'α', title: 'Alfa' },
  { label: 'β', insert: 'β', title: 'Beta' },
  { label: 'Δ', insert: 'Δ', title: 'Delta' },
  { label: 'Σ', insert: 'Σ', title: 'Sigma' },
  { label: '∠', insert: '∠', title: 'Sudut' },
  { label: '∞', insert: '∞', title: 'Tak terhingga' },
  { label: '→', insert: '→', title: 'Panah / Reaksi' },
  { label: 'H₂O', insert: 'H₂O', title: 'Rumus kimia air' },
  { label: 'CO₂', insert: 'CO₂', title: 'Rumus kimia karbon dioksida' },
];

const distributeWeights100 = <T extends { points: number }>(items: T[]): T[] => {
  if (items.length === 0) return items;
  const n = items.length;
  const base = Math.floor(100 / n);
  let remainder = 100 - base * n;
  return items.map((item, idx) => {
    const p = base + (idx < remainder ? 1 : 0);
    return { ...item, points: Math.max(1, p) };
  });
};

const distributeWeightsByDifficulty100 = <
  T extends { points: number; difficulty?: 'Mudah' | 'Sedang' | 'Sulit' }
>(
  items: T[]
): T[] => {
  if (items.length === 0) return items;
  const factors = items.map((it) => DIFFICULTY_WEIGHT_FACTORS[it.difficulty || 'Sedang'] || 2);
  const sumFactors = factors.reduce((s, f) => s + f, 0);
  if (sumFactors <= 0) return distributeWeights100(items);

  const rawPoints = factors.map((f) => Math.floor((100 * f) / sumFactors));
  let remainder = 100 - rawPoints.reduce((s, c) => s + c, 0);

  const orderByHardest = items
    .map((_, idx) => ({ idx, factor: factors[idx] }))
    .sort((a, b) => b.factor - a.factor || a.idx - b.idx);

  let cursor = 0;
  while (remainder > 0 && orderByHardest.length > 0) {
    const targetIdx = orderByHardest[cursor % orderByHardest.length].idx;
    rawPoints[targetIdx] += 1;
    remainder -= 1;
    cursor += 1;
  }

  return items.map((item, idx) => ({
    ...item,
    points: Math.max(1, rawPoints[idx])
  }));
};

const getDraftIssues = (q: Question): string[] => {
  const issues: string[] = [];
  const text = (q.question || '').trim();
  if (!text && !q.croppedAreaImageUrl && !q.imageUrl) {
    issues.push('Teks soal kosong');
  }
  if (q.croppedAreaImageUrl) {
    issues.push('Perlu diperiksa: area soal dipotong otomatis dari scan/PDF');
  }
  if (q.type === 'multiple_choice') {
    const opts = Array.isArray(q.options) ? q.options : [];
    const optImgs = Array.isArray(q.optionImages) ? q.optionImages : [];
    const validOptCount = opts.filter((o, i) => (o && o.trim().length > 0) || Boolean(optImgs[i])).length;
    if (validOptCount < 5) {
      issues.push(`Pilihan kurang dari 5 opsi (${validOptCount}/5)`);
    }
    const key = (q.correctAnswer || '').trim();
    if (!key) {
      issues.push('Kunci jawaban kosong');
    } else if (!opts.some((o) => o.trim().toLowerCase() === key.toLowerCase())) {
      issues.push('Kunci jawaban ganda atau tidak cocok dengan opsi');
    }
  } else if (q.type === 'true_false') {
    const key = (q.correctAnswer || '').trim().toLowerCase();
    if (key !== 'benar' && key !== 'salah') {
      issues.push('Kunci Benar/Salah belum dipilih');
    }
  } else {
    if (!(q.correctAnswer || '').trim()) {
      issues.push('Kunci jawaban / rubrik kosong');
    }
  }
  if (!Number.isFinite(Number(q.points)) || Number(q.points) <= 0) {
    issues.push('Bobot kosong / <= 0');
  }
  return issues;
};

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Pilihan Ganda',
  matching: 'Menjodohkan',
  fill_blank: 'Isian Singkat',
  essay: 'Uraian / Esai',
  true_false: 'Benar / Salah'
};

export const TeacherView: React.FC<TeacherViewProps> = ({
  currentUser,
  questions,
  onAddQuestion,
  onAddQuestionsBulk,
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
    'pdf_import' | 'manual' | 'exams' | 'remedial'
  >('pdf_import');

  React.useEffect(() => {
    if (activeTabKey === 'teacher_pdf_import') setActiveTab('pdf_import');
    else if (activeTabKey === 'teacher_manual') setActiveTab('manual');
    else if (activeTabKey === 'teacher_exams') setActiveTab('exams');
    else if (activeTabKey === 'teacher_remedial') setActiveTab('remedial');
    else if (activeTabKey === 'dashboard') setActiveTab('pdf_import');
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
  const teacherSubjectDefault = currentUser.subject?.trim() || 'Matematika Peminatan';
  const [mSubject, setMSubject] = useState(teacherSubjectDefault);
  const [mTopic, setMTopic] = useState('Geometri & Trigonometri');
  const [mGrade, setMGrade] = useState('XII');
  const [mCognitive, setMCognitive] = useState<CognitiveLevel>('C3 (Menerapkan)');
  const [mDifficulty, setMDifficulty] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sedang');
  const [mType, setMType] = useState<QuestionType>('multiple_choice');
  const [mPoints, setMPoints] = useState<number>(10);
  const [mQuestionText, setMQuestionText] = useState('');
  const [mOptions, setMOptions] = useState<string[]>(['', '', '', '', '']);
  const [mCorrectAnswer, setMCorrectAnswer] = useState('');
  const [mExplanation, setMExplanation] = useState('');
  const [mImageUrl, setMImageUrl] = useState<string>('');
  const [mImageCaption, setMImageCaption] = useState<string>('');
  const [mImageUrlInput, setMImageUrlInput] = useState<string>('');
  const [mGeneratingImage, setMGeneratingImage] = useState(false);

  // File Upload & Extraction States (.docx, .doc, .pdf)
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfSubject, setPdfSubject] = useState(teacherSubjectDefault);
  const [pdfGrade, setPdfGrade] = useState('XII');
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfDrafts, setPdfDrafts] = useState<PdfDraftQuestion[]>([]);
  const [generatingImageId, setGeneratingImageId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);
  const [uploadSourceMeta, setUploadSourceMeta] = useState<{ format?: string; detail?: string } | null>(null);

  // AI Generator Form
  const [subject, setSubject] = useState(teacherSubjectDefault);
  const [topic, setTopic] = useState('Turunan Fungsi & Integral Vektor');
  const [grade, setGrade] = useState('XII');
  const [cognitiveLevel, setCognitiveLevel] = useState<CognitiveLevel>('C4 (Menganalisis)');
  const [difficulty, setDifficulty] = useState<'Mudah' | 'Sedang' | 'Sulit'>('Sulit');
  const [questionType, setQuestionType] = useState<QuestionType>('multiple_choice');
  const [count, setCount] = useState(5);
  const [aiDefaultPoints, setAiDefaultPoints] = useState(15);
  const [isGenerating, setIsGenerating] = useState(false);
  const [unapprovedAiQuestions, setUnapprovedAiQuestions] = useState<Question[]>([]);

  // Gemini Context Caching & Code Execution states
  const [contextCacheEnabled, setContextCacheEnabled] = useState(true);
  const [codeExecutionEnabled, setCodeExecutionEnabled] = useState(true);
  const [useCodeExecution, setUseCodeExecution] = useState(true);
  const [codeExecutionTrace, setCodeExecutionTrace] = useState<{
    executableCodes: Array<{ language: string; code: string }>;
    executionResults: Array<{ outcome: string; output: string }>;
  } | null>(null);
  const [verifyingQuestionId, setVerifyingQuestionId] = useState<string | null>(null);
  const [questionVerifications, setQuestionVerifications] = useState<
    Record<
      string,
      {
        answer: string;
        executableCodes: Array<{ language: string; code: string }>;
        executionResults: Array<{ outcome: string; output: string }>;
      }
    >
  >({});
  const [activeCaches, setActiveCaches] = useState<Array<{
    name: string;
    displayName: string;
    totalTokenCount: number;
    expireTime: string | null;
  }>>([]);
  const [selectedCacheName, setSelectedCacheName] = useState<string>('');
  const [lastPdfCacheInfo, setLastPdfCacheInfo] = useState<{
    cached: boolean;
    name?: string;
    displayName?: string;
    totalTokenCount?: number;
    expireTime?: string | null;
    reason?: string;
  } | null>(null);
  const [cacheRefTitle, setCacheRefTitle] = useState('');
  const [cacheRefText, setCacheRefText] = useState('');
  const [isCreatingCache, setIsCreatingCache] = useState(false);
  const cacheFileInputRef = useRef<HTMLInputElement>(null);

  const loadActiveCaches = async () => {
    try {
      const res = await fetch('/api/gemini/caches');
      if (res.ok) {
        const data = await safeParseResponseJson(res);
        if (data.config) {
          setContextCacheEnabled(Boolean(data.config.enabled));
          if (typeof data.config.codeExecutionEnabled === 'boolean') {
            setCodeExecutionEnabled(Boolean(data.config.codeExecutionEnabled));
          }
        }
        if (Array.isArray(data.caches)) setActiveCaches(data.caches);
      }
    } catch {
      // ignore
    }
  };

  React.useEffect(() => {
    loadActiveCaches();
  }, []);

  React.useEffect(() => {
    const subj = currentUser.subject?.trim();
    if (subj) {
      setMSubject(subj);
      setPdfSubject(subj);
      setSubject(subj);
      setExamTitle(`Ujian Akhir Semester: ${subj}`);
    }
  }, [currentUser.id, currentUser.subject]);

  // Automatic Teacher Drafts Persistence (pdfDrafts, AI drafts, manual form) -> localStorage + server disk
  const teacherDraftKey = `examguard_teacher_drafts_v1_${currentUser.id}`;
  const draftHydratedRef = useRef(false);
  const draftUserInteractedRef = useRef(false);

  const buildTeacherDraftPayload = () => ({
    pdfDrafts,
    unapprovedAiQuestions,
    uploadSourceMeta,
    manualDraft: {
      mSubject,
      mTopic,
      mGrade,
      mCognitive,
      mDifficulty,
      mType,
      mPoints,
      mQuestionText,
      mOptions,
      mCorrectAnswer,
      mExplanation,
      mImageUrl,
      mImageCaption,
    },
    updatedAt: new Date().toISOString(),
  });

  const applyTeacherDraftData = (draftData: any) => {
    if (!draftData || typeof draftData !== 'object') return;
    if (Array.isArray(draftData.pdfDrafts) && draftData.pdfDrafts.length > 0) {
      setPdfDrafts(draftData.pdfDrafts);
    }
    if (Array.isArray(draftData.unapprovedAiQuestions) && draftData.unapprovedAiQuestions.length > 0) {
      setUnapprovedAiQuestions(draftData.unapprovedAiQuestions);
    }
    if (draftData.uploadSourceMeta && typeof draftData.uploadSourceMeta === 'object') {
      setUploadSourceMeta(draftData.uploadSourceMeta);
    }
    const md = draftData.manualDraft;
    if (md && typeof md === 'object') {
      if (md.mSubject) setMSubject(md.mSubject);
      if (md.mTopic) setMTopic(md.mTopic);
      if (md.mGrade) setMGrade(md.mGrade);
      if (md.mCognitive) setMCognitive(md.mCognitive);
      if (md.mDifficulty) setMDifficulty(md.mDifficulty);
      if (md.mType) setMType(md.mType);
      if (Number.isFinite(Number(md.mPoints))) setMPoints(Number(md.mPoints));
      if (typeof md.mQuestionText === 'string' && md.mQuestionText) setMQuestionText(md.mQuestionText);
      if (Array.isArray(md.mOptions) && md.mOptions.length > 0) setMOptions(md.mOptions);
      if (typeof md.mCorrectAnswer === 'string' && md.mCorrectAnswer) setMCorrectAnswer(md.mCorrectAnswer);
      if (typeof md.mExplanation === 'string' && md.mExplanation) setMExplanation(md.mExplanation);
      if (typeof md.mImageUrl === 'string' && md.mImageUrl) setMImageUrl(md.mImageUrl);
      if (typeof md.mImageCaption === 'string' && md.mImageCaption) setMImageCaption(md.mImageCaption);
    }
  };

  React.useEffect(() => {
    let cancelled = false;
    draftHydratedRef.current = false;
    draftUserInteractedRef.current = false;

    let localUpdatedAt = '';
    try {
      const raw = localStorage.getItem(teacherDraftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        localUpdatedAt = String(parsed?.updatedAt || '');
        applyTeacherDraftData(parsed);
      }
    } catch {
      // ignore invalid storage payload
    }

    fetch(`/api/teacher/drafts/${encodeURIComponent(currentUser.id)}`)
      .then((r) => (r.ok ? safeParseResponseJson(r) : null))
      .then((data) => {
        if (cancelled) return;
        const serverDraft = data?.draft;
        const serverUpdatedAt = String(serverDraft?.updatedAt || '');
        if (
          serverDraft &&
          !draftUserInteractedRef.current &&
          (!localUpdatedAt || (serverUpdatedAt && serverUpdatedAt >= localUpdatedAt))
        ) {
          applyTeacherDraftData(serverDraft);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          draftHydratedRef.current = true;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser.id, teacherDraftKey]);

  const latestTeacherDraftRef = useRef<any>(null);
  React.useEffect(() => {
    if (!draftHydratedRef.current) return;
    draftUserInteractedRef.current = true;
    const payload = buildTeacherDraftPayload();
    latestTeacherDraftRef.current = payload;
    try {
      localStorage.setItem(teacherDraftKey, JSON.stringify(payload));
    } catch {
      // ignore localStorage quota errors; full draft persists on server disk
    }
    const timer = setTimeout(() => {
      fetch(`/api/teacher/drafts/${encodeURIComponent(currentUser.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [
    currentUser.id,
    teacherDraftKey,
    pdfDrafts,
    unapprovedAiQuestions,
    uploadSourceMeta,
    mSubject,
    mTopic,
    mGrade,
    mCognitive,
    mDifficulty,
    mType,
    mPoints,
    mQuestionText,
    mOptions,
    mCorrectAnswer,
    mExplanation,
    mImageUrl,
    mImageCaption,
  ]);

  React.useEffect(() => {
    const flushDraft = () => {
      if (!draftHydratedRef.current || !latestTeacherDraftRef.current) return;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          navigator.sendBeacon(
            `/api/teacher/drafts/${encodeURIComponent(currentUser.id)}`,
            new Blob([JSON.stringify(latestTeacherDraftRef.current)], { type: 'application/json' })
          );
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', flushDraft);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      window.removeEventListener('beforeunload', flushDraft);
      window.removeEventListener('pagehide', flushDraft);
    };
  }, [currentUser.id]);

  // Automatic live autosave inside Bank Soal Edit Modal
  const lastAutosavedEditJsonRef = useRef<string>('');
  const editingQuestionIdRef = useRef<string | null>(null);
  React.useEffect(() => {
    if (!editingQuestion) {
      editingQuestionIdRef.current = null;
      lastAutosavedEditJsonRef.current = '';
      return;
    }
    if (editingQuestionIdRef.current !== editingQuestion.id) {
      editingQuestionIdRef.current = editingQuestion.id;
      lastAutosavedEditJsonRef.current = JSON.stringify(editingQuestion);
      return;
    }
    const serialized = JSON.stringify(editingQuestion);
    if (serialized === lastAutosavedEditJsonRef.current) return;
    const timer = setTimeout(() => {
      const cleanedRich =
        editingQuestion.richHtml && /<table|<img/i.test(editingQuestion.richHtml)
          ? editingQuestion.richHtml
          : undefined;
      lastAutosavedEditJsonRef.current = serialized;
      onUpdateQuestion({
        ...editingQuestion,
        richHtml: cleanedRich,
        points: Math.max(0, round2(Number(editingQuestion.points) || 0)),
      });
    }, 450);
    return () => clearTimeout(timer);
  }, [editingQuestion, onUpdateQuestion]);

  // Create Exam Form
  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  const [examTitle, setExamTitle] = useState(`Ujian Akhir Semester: ${teacherSubjectDefault}`);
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

  // Shared helper: Request automatic matplotlib chart (via Python Code Execution) or educational diagram from backend
  const requestAutoQuestionImage = async (params: {
    questionText: string;
    options?: string[];
    correctAnswer?: string;
    explanation?: string;
    subject?: string;
    topic?: string;
    hint?: string;
    useMatplotlib?: boolean;
  }): Promise<{ imageUrl: string; caption: string; method?: string; pythonCode?: string } | null> => {
    if (!params.questionText.trim()) {
      showToast('error', 'Isi teks soal terlebih dahulu agar AI dapat membuat grafik/gambar yang sesuai soal.');
      return null;
    }
    const response = await fetch('/api/gemini/generate-question-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...params,
        useMatplotlib: params.useMatplotlib ?? true,
        cachedContentName: selectedCacheName || undefined
      })
    });
    const data = await safeParseResponseJson(response);
    if (!response.ok || !data.success || !data.imageUrl) {
      throw new Error(data.error || 'Gagal membuat grafik/gambar otomatis untuk soal.');
    }
    return {
      imageUrl: data.imageUrl,
      caption: data.caption || '',
      method: data.method,
      pythonCode: data.pythonCode
    };
  };

  // ===================== FILE UPLOAD (.DOCX / .DOC / .PDF / GAMBAR) PARSER HANDLERS =====================
  const handleSelectPdfFile = (file: File | null) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isAllowedExt =
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.docx') ||
      lowerName.endsWith('.doc') ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName);
    const isAllowedMime =
      file.type === 'application/pdf' ||
      file.type === 'application/msword' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      file.type.startsWith('image/');
    if (!isAllowedExt && !isAllowedMime) {
      showToast('error', 'Format file tidak didukung. Unggah file Word (.docx, .doc), PDF (.pdf), atau Gambar soal (.png, .jpg, .webp).');
      return;
    }
    if (file.size === 0) {
      showToast('error', 'File yang dipilih kosong (0 byte).');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      showToast('error', 'Ukuran file maksimal adalah 25 MB.');
      return;
    }
    setPdfFile(file);
    setNotification(null);
  };

  const handleParsePdf = async () => {
    if (!pdfFile) {
      showToast('error', 'Pilih file soal (.docx, .doc, .pdf, atau gambar) terlebih dahulu.');
      return;
    }
    setIsParsingPdf(true);
    setNotification(null);
    setUploadSourceMeta(null);
    try {
      const base64File = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file soal dari perangkat.'));
        reader.readAsDataURL(pdfFile);
      });

      let renderedPages: { pageImages: string[]; extractedText: string; pageCount: number } | null = null;
      if (isPdfQuestionFile(pdfFile) || isImageQuestionFile(pdfFile)) {
        try {
          renderedPages = await renderQuestionFilePages(pdfFile);
        } catch (renderErr) {
          console.warn('Client canvas page render failed, falling back to server-only parse:', renderErr);
        }
      }

      const response = await fetch('/api/gemini/parse-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64File,
          fileName: pdfFile.name,
          mimeType: pdfFile.type,
          subject: pdfSubject,
          grade: pdfGrade,
          pageImages: renderedPages?.pageImages,
          extractedText: renderedPages?.extractedText
        })
      });

      const data = await safeParseResponseJson(response);
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Gagal membaca naskah soal dari file.');
      }

      const extracted: PdfDraftQuestion[] = (data.questions || []).map((q: Question) => ({
        ...q,
        points: round2(Number(q.points) || 0),
        previewMode: 'split'
      }));
      setPdfDrafts(extracted);

      const fmtLabel =
        data.sourceFormat === 'doc'
          ? 'Word .doc (dikonversi via LibreOffice)'
          : data.sourceFormat === 'docx'
          ? 'Word .docx (OOXML + OMML)'
          : data.sourceFormat === 'pdf_scan'
          ? 'PDF/Gambar Scan (OCR Vision + Crop)'
          : 'PDF Teks (OCR + Crop Gambar)';
      const detailParts: string[] = [];
      if (data.extractedImagesCount > 0) detailParts.push(`${data.extractedImagesCount} gambar/persamaan diekstrak`);
      if (data.croppedRegionsCount > 0) detailParts.push(`${data.croppedRegionsCount} area gambar dipotong`);
      setUploadSourceMeta({ format: fmtLabel, detail: detailParts.join(' · ') });

      const issuesCount = extracted.filter((d) => getDraftIssues(d).length > 0).length;
      showToast(
        issuesCount > 0 ? 'info' : 'success',
        `Berhasil membaca ${extracted.length} butir soal dari "${pdfFile.name}" (${fmtLabel}). ${
          issuesCount > 0
            ? `${issuesCount} soal ditandai perlu diperiksa pada pratinjau sebelum disimpan.`
            : 'Periksa pratinjau tampilan siswa lalu setujui.'
        }`
      );
    } catch (err: any) {
      showToast('error', err.message || 'Terjadi kesalahan saat mengekstrak file soal.');
    } finally {
      setIsParsingPdf(false);
    }
  };

  const updatePdfDraft = (id: string, patch: Partial<PdfDraftQuestion>) => {
    setPdfDrafts((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const handleEqualizeDraftWeights = () => {
    if (pdfDrafts.length === 0) return;
    setPdfDrafts((prev) => distributeWeights100(prev));
    showToast('success', `Bobot ${pdfDrafts.length} soal dibagi rata sehingga total tepat 100.00.`);
  };

  const handleDistributeDraftWeightsByDifficulty = () => {
    if (pdfDrafts.length === 0) return;
    setPdfDrafts((prev) => distributeWeightsByDifficulty100(prev));
    showToast(
      'success',
      `Bobot ${pdfDrafts.length} soal diatur otomatis menurut tingkat kesulitan (Sulit > Sedang > Mudah) dengan total tepat 100.00.`
    );
  };

  const handleGenerateImageForDraft = async (
    draft: PdfDraftQuestion,
    isPdfList: boolean
  ) => {
    setGeneratingImageId(draft.id);
    try {
      const res = await requestAutoQuestionImage({
        questionText: draft.question,
        options: draft.options,
        correctAnswer: draft.correctAnswer,
        explanation: draft.explanation,
        subject: draft.subject || subject,
        topic: draft.topic || topic,
        hint: draft.illustrationHint,
        useMatplotlib: true
      });
      if (res) {
        if (isPdfList) {
          updatePdfDraft(draft.id, {
            imageUrl: res.imageUrl,
            imageCaption: res.caption,
            chartPythonCode: res.pythonCode
          });
        } else {
          setUnapprovedAiQuestions((prev) =>
            prev.map((q) =>
              q.id === draft.id
                ? {
                    ...q,
                    imageUrl: res.imageUrl,
                    imageCaption: res.caption,
                    chartPythonCode: res.pythonCode
                  }
                : q
            )
          );
        }
        showToast(
          'success',
          res.method === 'matplotlib_code_execution'
            ? 'Grafik Python (matplotlib) berhasil dibuat sesuai soal & kunci jawaban tanpa membocorkan jawaban.'
            : 'Gambar ilustrasi otomatis berhasil dibuat mengikuti isi soal.'
        );
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat grafik/gambar otomatis.');
    } finally {
      setGeneratingImageId(null);
    }
  };

  const handleGenerateMissingPdfCharts = async () => {
    const targets = pdfDrafts.filter((d) => d.needsIllustration && !d.imageUrl);
    if (targets.length === 0) return;
    let built = 0;
    for (const draft of targets) {
      setGeneratingImageId(draft.id);
      try {
        const res = await requestAutoQuestionImage({
          questionText: draft.question,
          options: draft.options,
          correctAnswer: draft.correctAnswer,
          explanation: draft.explanation,
          subject: draft.subject || pdfSubject,
          topic: draft.topic || pdfSubject,
          hint: draft.illustrationHint,
          useMatplotlib: true
        });
        if (res) {
          updatePdfDraft(draft.id, {
            imageUrl: res.imageUrl,
            imageCaption: res.caption,
            chartPythonCode: res.pythonCode
          });
          built += 1;
        }
      } catch (err: any) {
        showToast('error', `Gagal membuat grafik untuk salah satu soal: ${err.message}`);
        break;
      }
    }
    setGeneratingImageId(null);
    if (built > 0) {
      showToast('success', `${built} grafik soal berhasil dibuat otomatis dengan Python (matplotlib)!`);
    }
  };

  const handleApprovePdfDraft = (draft: PdfDraftQuestion) => {
    const issues = getDraftIssues(draft);
    if (issues.length > 0) {
      showToast('error', `Soal #${draft.number || ''} belum memenuhi syarat: ${issues.join('; ')}`);
      return;
    }
    const { needsIllustration: _ni, illustrationHint: _ih, previewMode: _pm, ...cleanQuestion } = draft;
    onAddQuestion({
      ...cleanQuestion,
      points: round2(Number(cleanQuestion.points) || 0),
      needsReview: false,
      reviewReasons: [],
      approvedByTeacher: true
    });
    setPdfDrafts((prev) => prev.filter((item) => item.id !== draft.id));
    showToast('success', 'Soal terverifikasi berhasil disetujui & disimpan!');
  };

  const handleApproveAllPdfDrafts = () => {
    if (pdfDrafts.length === 0) return;
    const totalW = round2(pdfDrafts.reduce((s, d) => s + (Number(d.points) || 0), 0));
    if (Math.abs(totalW - 100) > 0.001) {
      showToast(
        'error',
        `Total bobot seluruh soal saat ini ${totalW.toFixed(2)} — wajib tepat 100.00 sebelum disetujui! Klik tombol "Bagi Rata" atau sesuaikan bobot tiap soal.`
      );
      return;
    }
    const invalidDrafts = pdfDrafts
      .map((d, idx) => ({ num: d.number || idx + 1, issues: getDraftIssues(d) }))
      .filter((x) => x.issues.length > 0);
    if (invalidDrafts.length > 0) {
      const first = invalidDrafts[0];
      showToast(
        'error',
        `Masih ada ${invalidDrafts.length} soal bermasalah (misal Soal #${first.num}: ${first.issues.join(', ')}). Perbaiki dahulu pada pratinjau.`
      );
      return;
    }

    const approvedQuestions: Question[] = pdfDrafts.map((draft) => {
      const { needsIllustration: _ni, illustrationHint: _ih, previewMode: _pm, ...cleanQuestion } = draft;
      return {
        ...cleanQuestion,
        points: round2(Number(cleanQuestion.points) || 0),
        needsReview: false,
        reviewReasons: [],
        approvedByTeacher: true
      };
    });

    if (onAddQuestionsBulk) {
      onAddQuestionsBulk(approvedQuestions);
    } else {
      approvedQuestions.forEach((q) => onAddQuestion(q));
    }

    const total = approvedQuestions.length;
    setPdfDrafts([]);
    showToast('success', `${total} soal terverifikasi (total bobot 100.00) berhasil disimpan setelah persetujuan guru!`);
  };

  // ===================== MANUAL QUESTION HANDLERS =====================
  const handleManualGenerateImage = async () => {
    setMGeneratingImage(true);
    try {
      const res = await requestAutoQuestionImage({
        questionText: mQuestionText,
        options: mType === 'multiple_choice' ? mOptions.filter(Boolean) : undefined,
        correctAnswer: mCorrectAnswer || undefined,
        explanation: mExplanation || undefined,
        subject: mSubject,
        topic: mTopic,
        useMatplotlib: true
      });
      if (res) {
        setMImageUrl(res.imageUrl);
        setMImageCaption(res.caption);
        showToast(
          'success',
          res.method === 'matplotlib_code_execution'
            ? 'Grafik Python (matplotlib) berhasil dibuat sesuai soal & kunci jawaban.'
            : 'Gambar diagram otomatis berhasil dibuat sesuai teks soal manual.'
        );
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
      if (finalOptions.length < 5) {
        showToast('error', 'Pilihan ganda sebaiknya memiliki 5 opsi jawaban A–E.');
        return;
      }
      if (!finalAnswer || !finalOptions.includes(finalAnswer)) {
        showToast('error', 'Pilih salah satu opsi A–E sebagai Kunci Jawaban terlebih dahulu.');
        return;
      }
    } else if (mType === 'true_false') {
      finalOptions = ['Benar', 'Salah'];
      if (finalAnswer !== 'Benar' && finalAnswer !== 'Salah') {
        showToast('error', 'Pilih kunci jawaban Benar atau Salah terlebih dahulu.');
        return;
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
      points: Math.max(0.01, round2(Number(mPoints) || 10)),
      subject: mSubject.trim() || 'Umum',
      topic: mTopic.trim() || 'Materi Umum',
      grade: mGrade,
      cognitiveLevel: mCognitive,
      difficulty: mDifficulty,
      approvedByTeacher: true,
      imageUrl: mImageUrl || undefined,
      imageCaption: mImageUrl ? mImageCaption.trim() || undefined : undefined,
      sourceFormat: 'manual'
    };

    onAddQuestion(newQ);
    // Reset form text & image
    setMQuestionText('');
    setMOptions(['', '', '', '', '']);
    setMCorrectAnswer('');
    setMExplanation('');
    setMImageUrl('');
    setMImageCaption('');
    setMImageUrlInput('');
    showToast('success', `Soal manual (${newQ.points} poin) berhasil disimpan!`);
    setActiveTab('pdf_import');
  };

  // ===================== BANK SOAL EDIT HANDLERS =====================
  const handleEditGenerateImage = async () => {
    if (!editingQuestion) return;
    setEditGeneratingImg(true);
    try {
      const res = await requestAutoQuestionImage({
        questionText: editingQuestion.question,
        options: editingQuestion.options,
        correctAnswer: editingQuestion.correctAnswer,
        explanation: editingQuestion.explanation,
        subject: editingQuestion.subject,
        topic: editingQuestion.topic,
        useMatplotlib: true
      });
      if (res) {
        setEditingQuestion({
          ...editingQuestion,
          imageUrl: res.imageUrl,
          imageCaption: res.caption,
          chartPythonCode: res.pythonCode
        });
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat grafik/gambar otomatis.');
    } finally {
      setEditGeneratingImg(false);
    }
  };

  const handleSaveEditedQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;
    const cleanedRich =
      editingQuestion.richHtml && /<table|<img/i.test(editingQuestion.richHtml)
        ? editingQuestion.richHtml
        : undefined;
    onUpdateQuestion({
      ...editingQuestion,
      richHtml: cleanedRich,
      points: Math.max(0, round2(Number(editingQuestion.points) || 0))
    });
    setEditingQuestion(null);
    showToast('success', 'Perubahan soal, tingkat kesulitan, bobot poin, & kunci jawaban berhasil disimpan!');
  };

  // ===================== AI GENERATOR & CONTEXT CACHING HANDLERS =====================
  const handleCreateManualCache = async (file?: File | null) => {
    if (!file && !cacheRefText.trim()) {
      showToast('error', 'Unggah file materi/PDF atau masukkan teks silabus referensi terlebih dahulu.');
      return;
    }
    setIsCreatingCache(true);
    try {
      let filePayload: any = {};
      if (file) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Gagal membaca file materi.'));
          reader.readAsDataURL(file);
        });
        filePayload = { fileBase64: base64, fileName: file.name, mimeType: file.type || '' };
      }

      const res = await fetch('/api/gemini/caches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: cacheRefTitle.trim() || file?.name || `Materi ${subject} (${grade})`,
          subject,
          grade,
          textContent: cacheRefText.trim() || undefined,
          ...filePayload
        })
      });
      const data = await safeParseResponseJson(res);
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal membuat Context Cache.');
      }
      if (data.cache?.name) {
        setSelectedCacheName(data.cache.name);
        await loadActiveCaches();
        setCacheRefTitle('');
        setCacheRefText('');
        showToast(
          'success',
          `Context Cache "${data.cache.displayName}" berhasil dibuat (${(data.cache.totalTokenCount || 0).toLocaleString()} token siap dipakai ulang)!`
        );
      }
    } catch (err: any) {
      showToast('error', err.message || 'Gagal membuat Context Cache.');
    } finally {
      setIsCreatingCache(false);
    }
  };

  const handleGenerateAI = async () => {
    setIsGenerating(true);
    setNotification(null);
    setCodeExecutionTrace(null);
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
          questionTypes: [questionType],
          cachedContentName: selectedCacheName || undefined,
          useCodeExecution: codeExecutionEnabled && useCodeExecution,
          autoGenerateCharts: codeExecutionEnabled && useCodeExecution
        })
      });

      const data = await safeParseResponseJson(response);
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Gagal menghasilkan soal dengan Gemini AI.');
      }
      if (data.codeExecutionInfo?.usedCodeExecution) {
        setCodeExecutionTrace({
          executableCodes: data.codeExecutionInfo.executableCodes || [],
          executionResults: data.codeExecutionInfo.executionResults || []
        });
      }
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
        const cacheUsage = data.cacheUsage;
        const cacheMsg =
          cacheUsage?.usedCache && cacheUsage?.cachedTokenCount > 0
            ? ` (Context Cache: ${Number(cacheUsage.cachedTokenCount).toLocaleString()} token dihemat!)`
            : '';
        const chartsCount = Number(data.codeExecutionInfo?.chartsGenerated || 0);
        const execMsg = data.codeExecutionInfo?.usedCodeExecution
          ? ` · Terverifikasi Python${chartsCount > 0 ? ` + ${chartsCount} Grafik Matplotlib` : ''}`
          : '';
        showToast(
          'info',
          `Gemini AI menghasilkan ${enriched.length} butir draft soal${cacheMsg}${execMsg}. Tinjau lalu setujui masuk Bank Soal.`
        );
      }
    } catch (err: any) {
      showToast('error', `Gagal menghasilkan soal: ${err.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleVerifyQuestionWithCodeExecution = async (q: Question) => {
    setVerifyingQuestionId(q.id);
    try {
      const res = await fetch('/api/gemini/code-execution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: q.question,
          options: q.options,
          subject: q.subject || subject,
          grade: q.grade || grade,
          cachedContentName: selectedCacheName || undefined
        })
      });
      const data = await safeParseResponseJson(res);
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Gagal menjalankan Code Execution.');
      }
      setQuestionVerifications((prev) => ({
        ...prev,
        [q.id]: {
          answer: data.answer || '',
          executableCodes: data.executableCodes || [],
          executionResults: data.executionResults || []
        }
      }));
      showToast('success', 'Verifikasi jawaban dengan Python Code Execution selesai!');
    } catch (err: any) {
      showToast('error', err.message || 'Gagal memverifikasi soal dengan Code Execution.');
    } finally {
      setVerifyingQuestionId(null);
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

  const handleEqualizeSelectedExamWeights = () => {
    const chosen = questions.filter((q) => selectedExamQuestionIds.includes(q.id));
    if (chosen.length === 0) return;
    const equalized = distributeWeights100(chosen);
    equalized.forEach((eq) => {
      onUpdateQuestion(eq);
    });
    showToast('success', `Bobot ${equalized.length} soal terpilih dibagi rata menjadi total tepat 100.00.`);
  };

  const handleDistributeSelectedExamWeightsByDifficulty = () => {
    const chosen = questions.filter((q) => selectedExamQuestionIds.includes(q.id));
    if (chosen.length === 0) return;
    const weighted = distributeWeightsByDifficulty100(chosen);
    weighted.forEach((eq) => {
      onUpdateQuestion(eq);
    });
    showToast(
      'success',
      `Bobot ${weighted.length} soal terpilih diatur otomatis berdasarkan tingkat kesulitan (Sulit > Sedang > Mudah, total 100.00).`
    );
  };

  const handleCreateExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenQuestions = questions.filter((q) => selectedExamQuestionIds.includes(q.id));
    if (chosenQuestions.length === 0) {
      showToast('error', 'Pilih minimal 1 butir soal untuk ujian ini.');
      return;
    }

    const totalWeight = round2(chosenQuestions.reduce((s, q) => s + (Number(q.points) || 0), 0));
    if (Math.abs(totalWeight - 100) > 0.001) {
      showToast(
        'error',
        `Ujian tidak dapat diterbitkan! Total bobot soal terpilih saat ini ${totalWeight.toFixed(2)} dan WAJIB tepat 100.00. Klik "Bagi Rata (100.00)" untuk menyeimbangkan otomatis.`
      );
      return;
    }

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
      allowTeacherMonitoring: false,
      allowReviewAfterExam: true,
      schoolId: currentUser.schoolId
    };

    onAddExam(newExam);
    setShowCreateExamModal(false);
    showToast(
      'success',
      `Ujian "${newExam.title}" (${chosenQuestions.length} soal · Total Bobot 100.00) berhasil diajukan ke Admin Sekolah.`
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

  const totalPdfPoints = round2(pdfDrafts.reduce((sum, q) => sum + (Number(q.points) || 0), 0));
  const isPdfWeightExact100 = Math.abs(totalPdfPoints - 100) <= 0.001;
  const problematicDraftsCount = pdfDrafts.filter((d) => getDraftIssues(d).length > 0).length;
  const selectedExamQuestionsList = questions.filter((q) => selectedExamQuestionIds.includes(q.id));
  const selectedExamTotalWeight = round2(
    selectedExamQuestionsList.reduce((sum, q) => sum + (Number(q.points) || 0), 0)
  );
  const isExamWeightExact100 = selectedExamQuestionsList.length > 0 && Math.abs(selectedExamTotalWeight - 100) <= 0.001;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Teacher Portal Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
            Portal Guru & Pengajar · {currentUser.name}
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
            Upload File Soal (.docx, .doc, .pdf), Buat Manual, & Terbitkan Ujian
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ekstrak otomatis rumus OMML/LaTeX/Kimia, tabel sel gabungan, teks Arab RTL, gambar soal/opsi, serta pratinjau wajib sebelum disimpan.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setActiveTab('pdf_import')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'pdf_import'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <FileUp className="w-3.5 h-3.5 text-teal-500" />
            <span>Upload File {pdfDrafts.length > 0 ? `(${pdfDrafts.length})` : ''}</span>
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



      {/* TAB 1: Upload & Ekstrak File Soal (.docx, .doc, .pdf) + Pratinjau & Koreksi Wajib */}
      {activeTab === 'pdf_import' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Upload Panel */}
            <div className="lg:col-span-4 bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 h-fit">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-teal-600" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Upload Naskah Soal
                  </h3>
                </div>
                <a
                  href="/api/templates/soal-ujian.docx"
                  download="template-soal-examguard.docx"
                  className="px-2.5 py-1 bg-slate-100 dark:bg-[#1E3340] hover:bg-teal-50 dark:hover:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
                >
                  <Download className="w-3 h-3" />
                  <span>Template .docx</span>
                </a>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Mendukung <strong>.docx</strong>, <strong>.doc</strong> (konversi otomatis via LibreOffice), dan <strong>.pdf</strong> (teks & hasil scan OCR). Rumus Word OMML, MathType, kimia mhchem, tabel sel gabungan, teks Arab RTL, & gambar pada soal/opsi tetap utuh.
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
                  accept=".docx,.doc,.pdf,.png,.jpg,.jpeg,.webp,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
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
                      {(pdfFile.size / 1024).toFixed(1)} KB · Klik untuk mengganti file
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Klik atau seret file (.docx, .doc, .pdf, atau Foto/Gambar)
                    </p>
                    <p className="text-[11px] text-slate-400">Maksimal 25 MB · PG (A–E), Menjodohkan, Isian, Uraian + Crop Gambar</p>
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
                    <span>Membaca Rumus, Tabel, Gambar & Kunci...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-400" />
                    <span>Ekstrak & Pratinjau Soal</span>
                  </>
                )}
              </button>

              {uploadSourceMeta && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13242E] border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
                  <p className="font-bold text-slate-800 dark:text-slate-200">
                    Parser: {uploadSourceMeta.format}
                  </p>
                  {uploadSourceMeta.detail && (
                    <p className="text-slate-500 dark:text-slate-400">{uploadSourceMeta.detail}</p>
                  )}
                </div>
              )}
            </div>

            {/* Extracted Questions Preview & Correction Panel */}
            <div className="lg:col-span-8 space-y-4">
              {/* Weight Running Total & Approval Bar */}
              <div className="p-4 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Eye className="w-4 h-4 text-teal-600" />
                      <span>Pratinjau & Koreksi Wajib ({pdfDrafts.length} Soal)</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Data baru disimpan setelah Anda menyetujui. Kunci kosong tidak pernah ditebak otomatis.
                    </p>
                  </div>

                  {pdfDrafts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDistributeDraftWeightsByDifficulty}
                        title="Atur poin lebih tinggi untuk soal Sulit dibanding Sedang & Mudah (total 100.00)"
                        className="px-3 py-1.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Layers className="w-3.5 h-3.5 text-teal-400" />
                        <span>Poin per Kesulitan (100.00)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleEqualizeDraftWeights}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B1820] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>Bagi Rata (100.00)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleApproveAllPdfDrafts}
                        disabled={!isPdfWeightExact100 || problematicDraftsCount > 0}
                        title={
                          !isPdfWeightExact100
                            ? 'Total bobot wajib tepat 100.00'
                            : problematicDraftsCount > 0
                            ? 'Perbaiki seluruh soal bermasalah terlebih dahulu'
                            : 'Simpan semua soal terverifikasi'
                        }
                        className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-400 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Setujui & Simpan Semua</span>
                      </button>
                    </div>
                  )}
                </div>

                {pdfDrafts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`font-bold tabular-nums px-2.5 py-1 rounded-lg border ${
                          isPdfWeightExact100
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                        }`}
                      >
                        Total Bobot Berjalan: {totalPdfPoints.toFixed(2)} / 100.00
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Bobot Kesulitan: Mudah 1× · Sedang 2× · Sulit 3×
                      </span>
                      {!isPdfWeightExact100 && (
                        <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                          Wajib tepat 100.00 (selisih {(100 - totalPdfPoints).toFixed(2)})
                        </span>
                      )}
                    </div>
                    {problematicDraftsCount > 0 && (
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {problematicDraftsCount} soal ditandai perlu diperiksa
                      </span>
                    )}
                  </div>
                )}
              </div>

              {pdfDrafts.length === 0 ? (
                <div className="p-10 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                  <FileUp className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-500">
                    Belum ada soal yang diunggah.
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Unduh template Word (.docx) atau unggah file soal (.docx / .doc / .pdf) di panel kiri untuk melihat pratinjau tampilan siswa.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pdfDrafts.map((draft, idx) => {
                    const issues = getDraftIssues(draft);
                    const hasIssues = issues.length > 0;
                    const mode = draft.previewMode || 'split';

                    return (
                      <div
                        key={draft.id}
                        className={`p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border shadow-xs space-y-4 ${
                          hasIssues
                            ? 'border-amber-400 dark:border-amber-600'
                            : 'border-teal-200 dark:border-teal-800/80'
                        }`}
                      >
                        {/* Draft Card Header */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-[#1B3644] text-white tabular-nums">
                              Soal #{draft.number || idx + 1}
                            </span>
                            <select
                              value={draft.type}
                              onChange={(e) => {
                                const nextType = e.target.value as QuestionType;
                                updatePdfDraft(draft.id, {
                                  type: nextType,
                                  ...(nextType === 'multiple_choice' && (!draft.options || draft.options.length === 0)
                                    ? { options: ['', '', '', '', ''] }
                                    : nextType === 'true_false'
                                    ? { options: ['Benar', 'Salah'] }
                                    : {})
                                });
                              }}
                              className="bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-semibold"
                            >
                              <option value="multiple_choice">Pilihan Ganda</option>
                              <option value="matching">Menjodohkan</option>
                              <option value="fill_blank">Isian Singkat</option>
                              <option value="essay">Uraian / Esai</option>
                              <option value="true_false">Benar / Salah</option>
                            </select>

                            <select
                              value={draft.difficulty || 'Sedang'}
                              onChange={(e) =>
                                updatePdfDraft(draft.id, {
                                  difficulty: e.target.value as 'Mudah' | 'Sedang' | 'Sulit'
                                })
                              }
                              title="Tingkat kesulitan menentukan bobot otomatis saat pakai Poin per Kesulitan"
                              className={`border rounded-lg px-2 py-1 text-[11px] font-bold ${
                                DIFFICULTY_BADGE_CLASSES[draft.difficulty || 'Sedang']
                              }`}
                            >
                              <option value="Mudah">Mudah (1×)</option>
                              <option value="Sedang">Sedang (2×)</option>
                              <option value="Sulit">Sulit (3×)</option>
                            </select>

                            <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-0.5">
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                Poin:
                              </span>
                              <input
                                type="number"
                                step="0.01"
                                min={0}
                                max={100}
                                value={draft.points}
                                onChange={(e) =>
                                  updatePdfDraft(draft.id, {
                                    points: Math.max(0, round2(parseFloat(e.target.value) || 0))
                                  })
                                }
                                className="w-16 bg-transparent text-[11px] font-bold text-amber-800 dark:text-amber-200 text-center outline-none tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[10px] font-bold">
                              {(['split', 'preview', 'edit'] as const).map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => updatePdfDraft(draft.id, { previewMode: m })}
                                  className={`px-2 py-1 cursor-pointer ${
                                    mode === m
                                      ? 'bg-[#1B3644] text-white'
                                      : 'bg-slate-50 dark:bg-[#1E3340] text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {m === 'split' ? 'Pratinjau + Edit' : m === 'preview' ? 'Tampilan Siswa' : 'Edit Saja'}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleApprovePdfDraft(draft)}
                              disabled={hasIssues}
                              className="px-3 py-1 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-400 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Setujui</span>
                            </button>
                            <button
                              type="button"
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

                        {/* Validation Alerts */}
                        {hasIssues && (
                          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span className="font-bold">Perlu Diperiksa:</span>
                            <span>{issues.join(' · ')}</span>
                          </div>
                        )}

                        <div className={mode === 'split' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : 'space-y-4'}>
                          {/* STUDENT-EXACT PREVIEW PANE */}
                          {(mode === 'split' || mode === 'preview') && (
                            <div className="p-4 rounded-xl bg-[#10222B] text-slate-100 border border-slate-700 space-y-3">
                              <div className="flex items-center justify-between text-[10px] font-bold text-teal-300 uppercase tracking-wider">
                                <span>Pratinjau Tampilan Siswa (KaTeX + mhchem)</span>
                                <span className="tabular-nums">{draft.points.toFixed(2)} Poin</span>
                              </div>

                              <RichContentRenderer
                                text={draft.question}
                                richHtml={draft.richHtml}
                                className="text-sm font-medium text-white leading-relaxed"
                                onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                              />

                              {draft.imageUrl && !hasInlineImageInHtml(draft.richHtml, draft.imageUrl) && (
                                <div className="pt-1">
                                  <ZoomableQuestionImage
                                    src={draft.imageUrl}
                                    caption={draft.imageCaption || 'Gambar Soal'}
                                    maxHeightClass="max-h-56"
                                    onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                                  />
                                </div>
                              )}

                              {draft.croppedAreaImageUrl &&
                                draft.croppedAreaImageUrl !== draft.imageUrl &&
                                !hasInlineImageInHtml(draft.richHtml, draft.croppedAreaImageUrl) && (
                                  <div className="pt-1">
                                    <ZoomableQuestionImage
                                      src={draft.croppedAreaImageUrl}
                                      caption="Potongan Area Soal (Scan)"
                                      maxHeightClass="max-h-56"
                                      onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                                    />
                                  </div>
                                )}

                              {draft.options && draft.options.length > 0 && (
                                <div className="space-y-2 pt-1">
                                  <p className="text-[10px] font-semibold text-slate-400">
                                    Klik salah satu opsi di bawah untuk memilih jawaban yang benar:
                                  </p>
                                  {draft.options.map((opt, oIdx) => {
                                    const optImg = draft.optionImages?.[oIdx];
                                    const optHtml = draft.optionRichHtml?.[oIdx];
                                    const isKey =
                                      Boolean(opt) &&
                                      Boolean(draft.correctAnswer) &&
                                      opt.trim().toLowerCase() === draft.correctAnswer.trim().toLowerCase();
                                    return (
                                      <div
                                        key={oIdx}
                                        onClick={() => {
                                          if (opt.trim()) {
                                            updatePdfDraft(draft.id, { correctAnswer: opt });
                                          }
                                        }}
                                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 text-xs transition-colors cursor-pointer ${
                                          isKey
                                            ? 'bg-emerald-950/60 border-emerald-400 text-white'
                                            : 'bg-[#182C37] hover:bg-[#1E3644] border-slate-700 text-slate-200'
                                        }`}
                                      >
                                        <span
                                          className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0 ${
                                            isKey ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-100'
                                          }`}
                                        >
                                          {String.fromCharCode(65 + oIdx)}
                                        </span>
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                          <RichContentRenderer
                                            text={opt}
                                            richHtml={optHtml || undefined}
                                            className="text-xs"
                                            onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                                          />
                                          {optImg && (
                                            <ZoomableQuestionImage
                                              src={optImg}
                                              caption={`Gambar Opsi ${String.fromCharCode(65 + oIdx)}`}
                                              maxHeightClass="max-h-28"
                                              onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                                            />
                                          )}
                                        </div>
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                            isKey
                                              ? 'bg-emerald-500 text-white'
                                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                                          }`}
                                        >
                                          {isKey ? '✓ Kunci' : 'Pilih'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {draft.type !== 'multiple_choice' && draft.type !== 'true_false' && (
                                <div className="pt-2 border-t border-slate-700/70">
                                  <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block mb-1">
                                    Kunci Jawaban / Rubrik Resmi
                                  </span>
                                  {mode === 'preview' ? (
                                    <input
                                      type="text"
                                      value={draft.correctAnswer}
                                      placeholder="Ketik kunci jawaban yang benar..."
                                      onChange={(e) =>
                                        updatePdfDraft(draft.id, { correctAnswer: e.target.value })
                                      }
                                      className="w-full bg-[#182C37] border border-slate-600 rounded-lg px-2.5 py-1.5 text-xs text-white"
                                    />
                                  ) : (
                                    <RichContentRenderer
                                      text={draft.correctAnswer || '— Belum diisi —'}
                                      className="text-xs text-emerald-200"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* INLINE CORRECTION EDITOR PANE */}
                          {(mode === 'split' || mode === 'edit') && (
                            <div className="space-y-3">
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                                  <label className="block text-[10px] font-bold text-slate-500">
                                    Edit Teks / Rumus LaTeX ($...$ atau \ce&#123;...&#125;)
                                  </label>
                                </div>
                                <div className="flex flex-wrap gap-1 mb-1.5">
                                  {MATH_SYMBOL_SNIPPETS.slice(0, 14).map((sn) => (
                                    <button
                                      key={sn.label}
                                      type="button"
                                      title={sn.title}
                                      onClick={() => {
                                        const clearSimpleHtml =
                                          draft.richHtml && !/<table|<img/i.test(draft.richHtml)
                                            ? { richHtml: undefined }
                                            : {};
                                        updatePdfDraft(draft.id, {
                                          question: `${draft.question}${draft.question && !draft.question.endsWith(' ') ? ' ' : ''}${sn.insert}`,
                                          ...clearSimpleHtml
                                        });
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E3340] hover:bg-teal-50 dark:hover:bg-teal-900/40 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                                    >
                                      {sn.label}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={3}
                                  value={draft.question}
                                  onChange={(e) => {
                                    const clearSimpleHtml =
                                      draft.richHtml && !/<table|<img/i.test(draft.richHtml)
                                        ? { richHtml: undefined }
                                        : {};
                                    updatePdfDraft(draft.id, {
                                      question: e.target.value,
                                      ...clearSimpleHtml
                                    });
                                  }}
                                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-medium"
                                />
                              </div>

                              {draft.richHtml !== undefined && (
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                    HTML Kaya / Tabel / RTL (Opsional)
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.richHtml || ''}
                                    onChange={(e) =>
                                      updatePdfDraft(draft.id, { richHtml: e.target.value || undefined })
                                    }
                                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-[11px] font-mono"
                                  />
                                </div>
                              )}

                              {/* Question Image Upload / Replace / Remove */}
                              <div className="p-2.5 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                  <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                                  <span>Gambar Soal</span>
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <label className="px-2.5 py-1 bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-600 hover:bg-slate-100 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                                    <Upload className="w-3 h-3" />
                                    <span>Upload / Ganti Gambar</span>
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
                                  {draft.imageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updatePdfDraft(draft.id, {
                                          imageUrl: undefined,
                                          imageCaption: undefined
                                        })
                                      }
                                      className="px-2 py-1 text-[11px] text-rose-600 font-semibold hover:underline cursor-pointer"
                                    >
                                      Hapus Gambar
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Options A-E & Answer Key Editor (with per-option images!) */}
                              {draft.type === 'multiple_choice' || draft.type === 'true_false' ? (
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-bold text-slate-500">
                                      Opsi A–E & Kunci Jawaban (Jangan biarkan kunci kosong)
                                    </label>
                                    {draft.type === 'multiple_choice' && (draft.options?.length || 0) < 5 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const cur = draft.options || [];
                                          const curImgs = draft.optionImages || [];
                                          updatePdfDraft(draft.id, {
                                            options: [...cur, ''],
                                            optionImages: [...curImgs, null]
                                          });
                                        }}
                                        className="text-[10px] font-bold text-teal-600 hover:underline cursor-pointer"
                                      >
                                        + Tambah Opsi ({String.fromCharCode(65 + (draft.options?.length || 0))})
                                      </button>
                                    )}
                                  </div>

                                  <div className="space-y-1.5">
                                    {(draft.options || []).map((opt, oIdx) => {
                                      const isCorrect =
                                        Boolean(draft.correctAnswer) &&
                                        opt.trim().toLowerCase() === draft.correctAnswer.trim().toLowerCase();
                                      const optImg = draft.optionImages?.[oIdx];
                                      return (
                                        <div
                                          key={oIdx}
                                          className={`p-2 rounded-lg border space-y-1.5 ${
                                            isCorrect
                                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                                              : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                                          }`}
                                        >
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[11px] font-bold px-1">
                                              {String.fromCharCode(65 + oIdx)}.
                                            </span>
                                            <input
                                              type="text"
                                              value={opt}
                                              placeholder={`Teks / LaTeX opsi ${String.fromCharCode(65 + oIdx)}`}
                                              onChange={(e) => {
                                                const nextVal = e.target.value;
                                                const updatedOpts = [...(draft.options || [])];
                                                const wasCorrect = isCorrect;
                                                updatedOpts[oIdx] = nextVal;
                                                updatePdfDraft(draft.id, {
                                                  options: updatedOpts,
                                                  ...(wasCorrect ? { correctAnswer: nextVal } : {})
                                                });
                                              }}
                                              className="flex-1 bg-transparent text-[11px] outline-none"
                                            />
                                            <label
                                              className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-[10px] cursor-pointer"
                                              title="Upload gambar untuk opsi ini"
                                            >
                                              📷
                                              <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                  const f = e.target.files?.[0];
                                                  if (f) {
                                                    readImageFile(f, (dataUrl) => {
                                                      const nextImgs = [...(draft.optionImages || new Array(draft.options?.length || 5).fill(null))];
                                                      nextImgs[oIdx] = dataUrl;
                                                      updatePdfDraft(draft.id, { optionImages: nextImgs });
                                                    });
                                                  }
                                                }}
                                              />
                                            </label>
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
                                          {optImg && (
                                            <div className="flex items-center gap-2 pl-5">
                                              <img
                                                src={optImg}
                                                alt={`Opsi ${String.fromCharCode(65 + oIdx)}`}
                                                className="h-12 rounded border bg-white object-contain"
                                              />
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const nextImgs = [...(draft.optionImages || [])];
                                                  nextImgs[oIdx] = null;
                                                  updatePdfDraft(draft.id, { optionImages: nextImgs });
                                                }}
                                                className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                                              >
                                                Hapus gambar opsi
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                    Kunci Jawaban / Pedoman Penskoran *
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.correctAnswer}
                                    placeholder="Isi kunci jawaban resmi..."
                                    onChange={(e) =>
                                      updatePdfDraft(draft.id, { correctAnswer: e.target.value })
                                    }
                                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-[11px]"
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Persistent Uploaded / Saved Questions Quick-Control Panel (manual points, key, difficulty) */}
          {questions.length > 0 && (
            <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-teal-600" />
                    <span>Daftar Soal Terunggah & Siap Ujian ({questions.length} Butir)</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Atur poin manual, tingkat kesulitan (Sulit lebih tinggi), atau pilih jawaban yang benar sebelum menyusun ujian.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const weighted = distributeWeightsByDifficulty100(questions);
                      weighted.forEach((wq) => onUpdateQuestion(wq));
                      showToast(
                        'success',
                        `Poin ${weighted.length} soal diatur otomatis menurut tingkat kesulitan (Sulit > Sedang > Mudah, total 100.00).`
                      );
                    }}
                    className="px-3 py-1.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-teal-400" />
                    <span>Poin per Kesulitan (100.00)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const eq = distributeWeights100(questions);
                      eq.forEach((item) => onUpdateQuestion(item));
                      showToast('success', `Bobot ${eq.length} soal dibagi rata menjadi total tepat 100.00.`);
                    }}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-[#0B1820] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>Bagi Rata (100.00)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openCreateExamModal();
                      setSelectedExamQuestionIds(questions.map((q) => q.id));
                    }}
                    className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Susun Ujian</span>
                  </button>
                </div>
              </div>

              {(() => {
                const totalSavedPoints = round2(questions.reduce((s, q) => s + (Number(q.points) || 0), 0));
                const isSavedExact100 = Math.abs(totalSavedPoints - 100) <= 0.001;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-bold tabular-nums px-2.5 py-1 rounded-lg border ${
                        isSavedExact100
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      }`}
                    >
                      Akumulasi Poin Saat Ini: {totalSavedPoints.toFixed(2)} / 100.00
                    </span>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={bankSearch}
                        onChange={(e) => setBankSearch(e.target.value)}
                        placeholder="Cari soal..."
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3">
                {questions
                  .filter((q) => {
                    const kw = bankSearch.trim().toLowerCase();
                    if (!kw) return true;
                    return (
                      q.question.toLowerCase().includes(kw) ||
                      (q.subject || '').toLowerCase().includes(kw) ||
                      (q.correctAnswer || '').toLowerCase().includes(kw)
                    );
                  })
                  .map((q, qIdx) => {
                    const diff = q.difficulty || 'Sedang';
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50/70 dark:bg-[#13242E] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#1B3644] text-white tabular-nums">
                              #{q.number || qIdx + 1}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {QUESTION_TYPE_LABELS[q.type]}
                            </span>
                            <select
                              value={diff}
                              onChange={(e) =>
                                onUpdateQuestion({
                                  ...q,
                                  difficulty: e.target.value as 'Mudah' | 'Sedang' | 'Sulit'
                                })
                              }
                              className={`border rounded-lg px-2 py-0.5 text-[11px] font-bold ${DIFFICULTY_BADGE_CLASSES[diff]}`}
                              title="Pilih tingkat kesulitan"
                            >
                              <option value="Mudah">Mudah (1×)</option>
                              <option value="Sedang">Sedang (2×)</option>
                              <option value="Sulit">Sulit (3×)</option>
                            </select>
                            <div className="flex items-center gap-1 bg-white dark:bg-[#1E3340] border border-amber-300 dark:border-amber-700 rounded-lg px-2 py-0.5">
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                Poin:
                              </span>
                              <input
                                type="number"
                                step="0.01"
                                min={0}
                                max={100}
                                value={q.points}
                                onChange={(e) =>
                                  onUpdateQuestion({
                                    ...q,
                                    points: Math.max(0, round2(parseFloat(e.target.value) || 0))
                                  })
                                }
                                className="w-14 bg-transparent text-[11px] font-bold text-slate-900 dark:text-white text-center outline-none tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingQuestion(q)}
                              className="px-2.5 py-1 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 hover:border-teal-500 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 text-teal-600" />
                              <span>Edit Lengkap</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteQuestion(q.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                              title="Hapus soal"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="text-xs text-slate-800 dark:text-slate-100 space-y-2">
                          <RichContentRenderer
                            text={q.question}
                            richHtml={q.richHtml}
                            onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                          />
                          {q.imageUrl && !hasInlineImageInHtml(q.richHtml, q.imageUrl) && (
                            <div className="pt-1">
                              <ZoomableQuestionImage
                                src={q.imageUrl}
                                caption={q.imageCaption || 'Gambar Soal'}
                                maxHeightClass="max-h-52"
                                onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                              />
                            </div>
                          )}
                          {q.croppedAreaImageUrl &&
                            q.croppedAreaImageUrl !== q.imageUrl &&
                            !hasInlineImageInHtml(q.richHtml, q.croppedAreaImageUrl) && (
                              <div className="pt-1">
                                <ZoomableQuestionImage
                                  src={q.croppedAreaImageUrl}
                                  caption="Potongan Area Dokumen Asli"
                                  maxHeightClass="max-h-52"
                                  onZoom={(src, cap) => setLightboxImage({ src, caption: cap })}
                                />
                              </div>
                            )}
                        </div>

                        {q.options && q.options.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {q.options.map((opt, oIdx) => {
                              const optImg = q.optionImages?.[oIdx];
                              const optHtml = q.optionRichHtml?.[oIdx];
                              const isKey =
                                Boolean(opt) &&
                                Boolean(q.correctAnswer) &&
                                opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() => {
                                    if (opt.trim()) {
                                      onUpdateQuestion({ ...q, correctAnswer: opt });
                                    }
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors ${
                                    isKey
                                      ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                                      : 'bg-white dark:bg-[#1E3340] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                                  }`}
                                  title="Klik untuk memilih jawaban ini sebagai kunci"
                                >
                                  <span className="font-bold">{String.fromCharCode(65 + oIdx)}.</span>
                                  <div className="flex flex-col items-start gap-1 text-left">
                                    <RichContentRenderer
                                      text={opt}
                                      richHtml={optHtml || undefined}
                                      className="inline-block"
                                      onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                                    />
                                    {optImg && (
                                      <img
                                        src={optImg}
                                        alt={`Gambar Opsi ${String.fromCharCode(65 + oIdx)}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setLightboxImage({
                                            src: optImg,
                                            caption: `Gambar Opsi ${String.fromCharCode(65 + oIdx)}`
                                          });
                                        }}
                                        className="max-h-16 rounded border border-slate-300 bg-white p-0.5 object-contain cursor-zoom-in"
                                      />
                                    )}
                                  </div>
                                  {isKey && <span>✓</span>}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Kunci Jawaban:
                            </span>
                            <input
                              type="text"
                              value={q.correctAnswer}
                              placeholder="Isi jawaban yang benar..."
                              onChange={(e) =>
                                onUpdateQuestion({ ...q, correctAnswer: e.target.value })
                              }
                              className="flex-1 min-w-[200px] bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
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
                <option value="matching">Menjodohkan</option>
                <option value="fill_blank">Isian Singkat</option>
                <option value="essay">Uraian / Esai</option>
                <option value="true_false">Benar / Salah</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Bobot / Poin Soal</label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                max={100}
                required
                value={mPoints}
                onChange={(e) => setMPoints(Math.max(0.01, round2(parseFloat(e.target.value) || 0)))}
                className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-xs font-bold tabular-nums"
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
            <label className="block text-xs font-semibold mb-1">
              Teks Pertanyaan (Mendukung LaTeX $...$, pangkat x^2 / 10^-5, dan kimia \ce&#123;...&#125;)
            </label>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {MATH_SYMBOL_SNIPPETS.map((sn) => (
                <button
                  key={sn.label}
                  type="button"
                  title={sn.title}
                  onClick={() =>
                    setMQuestionText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${sn.insert}`)
                  }
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1E3340] hover:bg-teal-50 dark:hover:bg-teal-900/40 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {sn.label}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={mQuestionText}
              onChange={(e) => setMQuestionText(e.target.value)}
              placeholder="Contoh: Hitung hasil $2^5 + 10^{-3}$ atau reaksi $\\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}$"
              className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs"
            />
            {mQuestionText.trim() && (
              <div className="mt-2 p-3 rounded-xl bg-[#10222B] text-slate-100 border border-slate-700">
                <span className="text-[10px] font-bold text-teal-300 uppercase tracking-wider block mb-1">
                  Pratinjau Rumus & Teks Siswa
                </span>
                <RichContentRenderer text={mQuestionText} className="text-xs text-white" />
              </div>
            )}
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

          {(mType === 'essay' || mType === 'fill_blank' || mType === 'matching') && (
            <div>
              <label className="block text-xs font-semibold mb-1">
                {mType === 'matching'
                  ? 'Kunci Jawaban Pasangan Menjodohkan (misal: 1-C, 2-A, 3-B)'
                  : 'Kunci Jawaban / Pedoman Penskoran'}
              </label>
              <textarea
                rows={2}
                required
                value={mCorrectAnswer}
                onChange={(e) => setMCorrectAnswer(e.target.value)}
                placeholder={
                  mType === 'matching'
                    ? 'Tuliskan pasangan jawaban yang benar (misal: 1-C, 2-A, 3-B)...'
                    : 'Tuliskan jawaban benar atau rubrik poin uraian...'
                }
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

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>KKM: {ex.passingScore || 75}</span>
                  <span>Acak Soal: {ex.shuffleQuestions ? 'Ya' : 'Tidak'}</span>
                  <span className={ex.allowTeacherMonitoring ? 'text-teal-600 font-semibold' : 'text-slate-400'}>
                    {ex.allowTeacherMonitoring ? '✓ Monitoring Mapel Diizinkan' : '🔒 Monitoring: Admin Sekolah'}
                  </span>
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
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Edit Butir Soal, Bobot Poin, &amp; Gambar
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  ✓ Tersimpan otomatis
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (editingQuestion) {
                    const cleanedRich =
                      editingQuestion.richHtml && /<table|<img/i.test(editingQuestion.richHtml)
                        ? editingQuestion.richHtml
                        : undefined;
                    onUpdateQuestion({
                      ...editingQuestion,
                      richHtml: cleanedRich,
                      points: Math.max(0, round2(Number(editingQuestion.points) || 0)),
                    });
                  }
                  setEditingQuestion(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedQuestion} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                  <label className="block font-semibold mb-1">Tingkat Kesulitan</label>
                  <select
                    value={editingQuestion.difficulty || 'Sedang'}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        difficulty: e.target.value as 'Mudah' | 'Sedang' | 'Sulit'
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 font-semibold"
                  >
                    <option value="Mudah">Mudah (1×)</option>
                    <option value="Sedang">Sedang (2×)</option>
                    <option value="Sulit">Sulit (3×)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Bobot Poin</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={editingQuestion.points}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        points: Math.max(0, round2(parseFloat(e.target.value) || 0))
                      })
                    }
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 font-bold tabular-nums"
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
                <div className="flex flex-wrap gap-1 mb-1.5">
                  {MATH_SYMBOL_SNIPPETS.slice(0, 14).map((sn) => (
                    <button
                      key={sn.label}
                      type="button"
                      title={sn.title}
                      onClick={() =>
                        setEditingQuestion({
                          ...editingQuestion,
                          question: `${editingQuestion.question}${editingQuestion.question && !editingQuestion.question.endsWith(' ') ? ' ' : ''}${sn.insert}`
                        })
                      }
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E3340] hover:bg-teal-50 dark:hover:bg-teal-900/40 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {sn.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  required
                  value={editingQuestion.question}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, question: e.target.value })
                  }
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2.5"
                />
                {editingQuestion.question.trim() && (
                  <div className="mt-2 p-2.5 rounded-xl bg-[#10222B] text-white border border-slate-700">
                    <span className="text-[10px] font-bold text-teal-300 uppercase block mb-1">
                      Pratinjau Rumus
                    </span>
                    <RichContentRenderer text={editingQuestion.question} className="text-xs text-white" />
                  </div>
                )}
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

                {(editingQuestion.imageUrl || editingQuestion.croppedAreaImageUrl) && (
                  <div className="flex items-start gap-3">
                    <img
                      src={editingQuestion.imageUrl || editingQuestion.croppedAreaImageUrl}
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
                            croppedAreaImageUrl: undefined,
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
                      const optImg = editingQuestion.optionImages?.[idx];
                      return (
                        <div
                          key={idx}
                          className={`p-1.5 rounded-lg border space-y-1.5 ${
                            isCorrect
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                              : 'bg-slate-50 dark:bg-[#1E3340] border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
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
                          {optImg && (
                            <img
                              src={optImg}
                              alt={`Gambar Opsi ${String.fromCharCode(65 + idx)}`}
                              className="max-h-16 rounded border bg-white object-contain p-0.5"
                            />
                          )}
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

              {/* Select Questions from Bank + Weight = 100.00 Enforcer */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    Pilih Soal ({selectedExamQuestionIds.length} terpilih)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDistributeSelectedExamWeightsByDifficulty}
                      disabled={selectedExamQuestionsList.length === 0}
                      title="Atur poin otomatis: soal Sulit lebih tinggi dari Sedang dan Mudah"
                      className="px-2.5 py-1 bg-[#1B3644] hover:bg-[#132833] disabled:opacity-40 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3 h-3 text-teal-400" />
                      <span>Poin per Kesulitan</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleEqualizeSelectedExamWeights}
                      disabled={selectedExamQuestionsList.length === 0}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B1820] rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Scale className="w-3 h-3" />
                      <span>Bagi Rata (100.00)</span>
                    </button>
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
                </div>

                <div
                  className={`p-2 rounded-xl border text-[11px] font-bold flex items-center justify-between tabular-nums ${
                    isExamWeightExact100
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <span>Total Bobot Ujian: {selectedExamTotalWeight.toFixed(2)} / 100.00</span>
                  <span>{isExamWeightExact100 ? '✓ Siap Terbit' : 'Wajib tepat 100.00'}</span>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1.5 p-2 bg-slate-50 dark:bg-[#13242E] rounded-xl border border-slate-200 dark:border-slate-700">
                  {questions.map((q, idx) => {
                    const checked = selectedExamQuestionIds.includes(q.id);
                    const diff = q.difficulty || 'Sedang';
                    return (
                      <div
                        key={q.id}
                        className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#1E3340]"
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
                          className="cursor-pointer"
                        />
                        {(q.imageUrl || q.croppedAreaImageUrl) && (
                          <img
                            src={q.imageUrl || q.croppedAreaImageUrl}
                            alt={`Gambar Soal #${idx + 1}`}
                            className="w-10 h-10 object-contain bg-white rounded border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-medium truncate">
                            #{idx + 1} · {q.question}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {q.subject || 'Umum'} · Kunci: {q.correctAnswer || 'Kosong'} {(q.imageUrl || q.croppedAreaImageUrl) ? '· Bergambar' : ''}
                          </p>
                        </div>
                        <select
                          value={diff}
                          onChange={(e) =>
                            onUpdateQuestion({
                              ...q,
                              difficulty: e.target.value as 'Mudah' | 'Sedang' | 'Sulit'
                            })
                          }
                          className={`border rounded-md px-1 py-0.5 text-[10px] font-bold ${DIFFICULTY_BADGE_CLASSES[diff]}`}
                          title="Tingkat kesulitan soal"
                        >
                          <option value="Mudah">Mudah</option>
                          <option value="Sedang">Sedang</option>
                          <option value="Sulit">Sulit</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          max={100}
                          value={q.points}
                          onChange={(e) =>
                            onUpdateQuestion({
                              ...q,
                              points: Math.max(0, round2(parseFloat(e.target.value) || 0))
                            })
                          }
                          className="w-16 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-center tabular-nums"
                          title="Edit bobot soal"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingQuestion(q)}
                          className="p-1 text-slate-400 hover:text-teal-600 cursor-pointer"
                          title="Edit soal & pilih kunci jawaban"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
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
                  disabled={!isExamWeightExact100}
                  className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:bg-slate-400 disabled:cursor-not-allowed text-white rounded-lg font-bold cursor-pointer"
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

      <ImageLightbox
        imageUrl={lightboxImage?.src || null}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
