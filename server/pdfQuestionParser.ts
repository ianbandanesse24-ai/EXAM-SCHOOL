import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import sharp from "sharp";
import { buildQuestionReviewFlags, ExtractedQuestionDraft } from "./docQuestionParser";
import { formatAllMathToUnicode } from "./mathToUnicode";

const execFileAsync = promisify(execFile);

interface NormalizedBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

function isValidBox(box: any): box is [number, number, number, number] {
  if (!Array.isArray(box) || box.length !== 4) return false;
  const nums = box.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return false;
  const [ymin, xmin, ymax, xmax] = nums;
  return ymax > ymin + 8 && xmax > xmin + 8 && ymin >= 0 && xmin >= 0 && ymax <= 1050 && xmax <= 1050;
}

async function cropNormalizedRegion(
  pagePngPath: string,
  box: [number, number, number, number],
  paddingPx = 12
): Promise<string | undefined> {
  try {
    const img = sharp(pagePngPath);
    const meta = await img.metadata();
    const w = meta.width || 0;
    const h = meta.height || 0;
    if (w < 20 || h < 20) return undefined;

    const [ymin, xmin, ymax, xmax] = box.map((n) => Math.max(0, Math.min(1000, Number(n))));
    const left = Math.max(0, Math.floor((xmin / 1000) * w) - paddingPx);
    const top = Math.max(0, Math.floor((ymin / 1000) * h) - paddingPx);
    const right = Math.min(w, Math.ceil((xmax / 1000) * w) + paddingPx);
    const bottom = Math.min(h, Math.ceil((ymax / 1000) * h) + paddingPx);

    const cropW = right - left;
    const cropH = bottom - top;
    if (cropW < 16 || cropH < 16) return undefined;

    const croppedBuf = await sharp(pagePngPath)
      .extract({ left, top, width: cropW, height: cropH })
      .png({ compressionLevel: 8 })
      .toBuffer();

    return `data:image/png;base64,${croppedBuf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

export async function parsePdfQuestionsMultimodal(params: {
  ai: GoogleGenAI;
  pdfBuffer: Buffer;
  pdfBase64Clean: string;
  fileName: string;
  subject: string;
  grade: string;
  generateContentWithModelFallback: (opts: {
    ai: GoogleGenAI;
    contents: any;
    config?: any;
  }) => Promise<{ response: any; modelUsed: string }>;
  safeParseJson: (raw: string, fallback: any) => any;
}): Promise<{
  questions: ExtractedQuestionDraft[];
  sourceFormat: "pdf_text" | "pdf_scan";
  pageCount: number;
  modelUsed: string;
  croppedRegionsCount: number;
}> {
  const {
    ai,
    pdfBuffer,
    pdfBase64Clean,
    fileName,
    subject,
    grade,
    generateContentWithModelFallback,
    safeParseJson,
  } = params;

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "examguard-pdf-"));

  try {
    const pdfPath = path.join(tmpDir, "source.pdf");
    await fs.promises.writeFile(pdfPath, pdfBuffer);

    // 1. Inspect text layer via pdftotext to distinguish text PDF vs scanned PDF
    let extractedText = "";
    try {
      const { stdout } = await execFileAsync("pdftotext", ["-layout", pdfPath, "-"], {
        timeout: 15000,
        maxBuffer: 10 * 1024 * 1024,
      });
      extractedText = (stdout || "").trim();
    } catch {
      extractedText = "";
    }

    // 2. Render PDF pages to high-res PNGs via pdftoppm for visual OCR (optional/fallback if pdftoppm is available)
    let pageFiles: string[] = [];
    try {
      const pagePrefix = path.join(tmpDir, "page");
      await execFileAsync("pdftoppm", ["-png", "-r", "180", pdfPath, pagePrefix], {
        timeout: 45000,
      });

      pageFiles = (await fs.promises.readdir(tmpDir))
        .filter((f) => /^page-\d+\.png$/i.test(f))
        .sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] || "0", 10);
          const nb = parseInt(b.match(/\d+/)?.[0] || "0", 10);
          return na - nb;
        })
        .map((f) => path.join(tmpDir, f));
    } catch {
      pageFiles = [];
    }

    const pageCount = pageFiles.length || 1;
    const isScannedPdf = extractedText.replace(/\s+/g, "").length < pageCount * 60;
    const sourceFormat: "pdf_text" | "pdf_scan" = isScannedPdf ? "pdf_scan" : "pdf_text";

    // Build multimodal parts: attach rendered page PNGs if available, otherwise fallback to PDF inlineData
    const parts: any[] = [];
    const maxPagesToSend = Math.min(pageFiles.length, 15);
    for (let i = 0; i < maxPagesToSend; i++) {
      const imgBuf = await fs.promises.readFile(pageFiles[i]);
      parts.push({ text: `=== HALAMAN ${i + 1} ===` });
      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: imgBuf.toString("base64"),
        },
      });
    }

    if (pageFiles.length === 0) {
      parts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: pdfBase64Clean,
        },
      });
    }

    const tStartPdf = Date.now();
    const prompt = `Ekstrak SELURUH butir soal ujian dari gambar halaman PDF "${fileName}" (Mapel: "${subject}", Kelas: "${grade}").
${extractedText ? `\nTeks PDF:\n"""\n${extractedText.slice(0, 14000)}\n"""\n` : "\nPDF ini hasil SCAN. Baca semua teks, angka, tabel, simbol, dan rumus dengan OCR.\n"}

ATURAN WAJIB:
1. Urutan soal persis seperti dokumen (nomor 1, 2, 3, ...).
2. "type": salah satu dari "multiple_choice", "matching", "fill_blank", "essay", "true_false".
3. RUMUS & SIMBOL (ATURAN WAJIB):
   - JANGAN gunakan tanda $ atau $$ untuk rumus.
   - JANGAN tampilkan kode LaTeX seperti \\frac, \\sqrt, \\times, atau ^{ }.
   - Tulis rumus dengan simbol Unicode yang langsung terbaca:
     * Pangkat dan indeks: x², a³, H₂O, CO₂
     * Operasi: × ÷ ± − ≤ ≥ ≠ ≈
     * Akar dan simbol: √ ∛ π θ α β Δ Σ ∠ ° ∞ →
   - Pecahan sederhana ditulis (a + b)/c, dengan tanda kurung yang jelas.
   - Rumus penting diletakkan di baris tersendiri.
   - Sebelum menghasilkan JSON, periksa bahwa tidak ada $ atau kode LaTeX yang tersisa pada rumus.
   - Contoh benar: x = (−b ± √(b² − 4ac)) / 2a
   - Contoh salah: $x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$
4. Jika ada tabel (termasuk sel gabungan), tulis HTML <table>...</table> (pakai colspan/rowspan) di "richHtml". Jika tidak ada tabel/RTL khusus, isi "".
5. Pilihan ganda: masukkan opsi A-E ke array "options" (tanpa awalan "A. "), pertahankan rumus/pangkat dalam format Unicode bersih di setiap opsi.
6. KUNCI JAWABAN: Ekstrak "correctAnswer" HANYA jika tertulis eksplisit di dokumen. DILARANG MENEBAK! Jika tidak ada kunci, isi "".
7. BOBOT & KESULITAN: Ekstrak "points" (angka) jika tertulis, selain itu 0. Isi "difficulty": "Mudah", "Sedang", atau "Sulit" jika tercantum (bawaan "Sedang").
8. KOORDINAT GAMBAR/GRAFIK (integer 0-1000 skala halaman: [ymin, xmin, ymax, xmax]):
   - "pageNumber": halaman 1..${maxPagesToSend}.
   - "questionBox": [ymin, xmin, ymax, xmax] area penuh soal.
   - "diagramBox": [ymin, xmin, ymax, xmax] HANYA jika soal punya grafik/diagram/gambar (atau null jika tidak ada).
   - "optionBoxStrings": array string "ymin,xmin,ymax,xmax" sejajar "options" HANYA untuk opsi bergambar (atau [] jika semua opsi teks).
   - "ocrFailed": true HANYA jika teks/rumus buram atau gagal dibaca akurat.

FORMAT OUTPUT JSON ARRAY SAJA (tanpa teks tambahan):
[
  {
    "number": 1,
    "type": "multiple_choice",
    "difficulty": "Sedang",
    "question": "Jika diketahui persamaan kuadrat ax² + bx + c = 0, rumus nilai x adalah x = (−b ± √(b² − 4ac)) / 2a",
    "richHtml": "",
    "options": ["x = (−b ± √(b² − 4ac)) / 2a", "x = (−b ± √(b² + 4ac)) / 2a", "x = (b ± √(b² − 4ac)) / 2a", "x = (−b ± 4ac) / 2a", "x = −b / 2a"],
    "correctAnswer": "A",
    "points": 50,
    "pageNumber": 1,
    "questionBox": [80, 50, 480, 950],
    "diagramBox": [140, 60, 340, 560],
    "optionBoxStrings": [],
    "ocrFailed": false,
    "imageCaption": "Grafik kecepatan terhadap waktu"
  }
]`;

    const { response, modelUsed } = await generateContentWithModelFallback({
      ai,
      contents: [...parts, prompt],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        temperature: 0.1,
        maxOutputTokens: 4096,
        systemInstruction:
          "Anda mesin OCR & ekstraksi soal ujian Indonesia. Keluarkan JSON array valid secara ringkas. Jangan pernah menebak kunci jawaban.",
        responseMimeType: "application/json",
      },
    });
    console.info(`[PDF Parser] Gemini (${modelUsed}) completed in ${Date.now() - tStartPdf}ms`);

    const parsed = safeParseJson(response.text || "[]", []);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      // Ultimate fallback for unreadable scanned PDF: crop entire page as 1 reviewable question so teacher is never blocked!
      if (pageFiles.length > 0) {
        const firstPageBuf = await fs.promises.readFile(pageFiles[0]);
        const fallbackImg = `data:image/png;base64,${firstPageBuf.toString("base64")}`;
        return {
          questions: [
            {
              id: `q-pdf-fallback-${Date.now()}-1`,
              number: 1,
              type: "essay",
              question: "[Hasil scan gagal dibaca otomatis — lihat gambar terlampir dan lengkapi soal]",
              correctAnswer: "",
              explanation: "",
              points: 100,
              subject,
              topic: subject,
              grade,
              cognitiveLevel: "C3 (Menerapkan)",
              difficulty: "Sedang",
              approvedByTeacher: false,
              imageUrl: fallbackImg,
              croppedAreaImageUrl: fallbackImg,
              needsReview: true,
              reviewReasons: ["Perlu diperiksa: hasil scan PDF tidak terbaca otomatis, halaman dipotong sebagai gambar"],
              sourceOrder: 1,
              sourceFormat,
            },
          ],
          sourceFormat,
          pageCount,
          modelUsed,
          croppedRegionsCount: 1,
        };
      }
        return {
          questions: [
            {
              id: `q-pdf-fallback-${Date.now()}-1`,
              number: 1,
              type: "multiple_choice",
              question: "Soal dari Dokumen PDF (Silakan Edit Teks Soal)",
              options: ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"],
              correctAnswer: "",
              explanation: "",
              points: 100,
              subject,
              topic: subject,
              grade,
              cognitiveLevel: "C3 (Menerapkan)",
              difficulty: "Sedang",
              approvedByTeacher: false,
              needsReview: true,
              reviewReasons: ["Perlu diperiksa: struktur PDF tidak terdeteksi otomatis, silakan lengkapi"],
              sourceOrder: 1,
              sourceFormat,
            },
          ],
          sourceFormat,
          pageCount,
          modelUsed,
          croppedRegionsCount: 0,
        };
    }

    const validTypes = new Set(["multiple_choice", "essay", "true_false", "fill_blank", "matching"]);
    const validDifficulty = new Set(["Mudah", "Sedang", "Sulit"]);
    const validCognitive = new Set([
      "C1 (Mengingat)",
      "C2 (Memahami)",
      "C3 (Menerapkan)",
      "C4 (Menganalisis)",
      "C5 (Mengevaluasi)",
      "C6 (Mencipta)",
    ]);

    let croppedRegionsCount = 0;
    const nowTs = Date.now();
    const questions: ExtractedQuestionDraft[] = [];

    const normalizeQuestionType = (rawType: string, itm: any): ExtractedQuestionDraft["type"] => {
      const t = String(rawType || "").toLowerCase().trim();
      if (/kompleks|pilihan_ganda|ganda/i.test(t)) return "multiple_choice";
      if (/benar|salah|true_false/i.test(t)) return "true_false";
      if (/jodoh|matching/i.test(t)) return "matching";
      if (/isian|singkat|fill/i.test(t)) return "fill_blank";
      if (/uraian|essay/i.test(t)) return "essay";
      return Array.isArray(itm.options) && itm.options.length >= 2 ? "multiple_choice" : "essay";
    };

    for (let idx = 0; idx < parsed.length; idx++) {
      const item = parsed[idx] || {};
      const qType: ExtractedQuestionDraft["type"] = normalizeQuestionType(item.type, item);

      const cleanedOptions = Array.isArray(item.options)
        ? item.options.map((opt: any) => String(opt || "").trim()).slice(0, 5)
        : [];

      // Resolve key ONLY if actually present (never guess!)
      let resolvedAnswer = String(item.correctAnswer || "").trim();
      if (qType === "multiple_choice" && cleanedOptions.length > 0 && resolvedAnswer) {
        const exact = cleanedOptions.find((o: string) => o.toLowerCase() === resolvedAnswer.toLowerCase());
        if (exact) {
          resolvedAnswer = exact;
        } else {
          const singleLetter = resolvedAnswer.match(/^(?:opsi\s*|pilihan\s*)?([A-Ea-e])(?:\s*[\.\)]|$)/i);
          if (singleLetter) {
            const optionIdx = singleLetter[1].toUpperCase().charCodeAt(0) - 65;
            if (cleanedOptions[optionIdx]) {
              resolvedAnswer = cleanedOptions[optionIdx];
            }
          }
        }
      } else if (qType === "true_false") {
        if (/^benar$/i.test(resolvedAnswer)) resolvedAnswer = "Benar";
        else if (/^salah$/i.test(resolvedAnswer)) resolvedAnswer = "Salah";
        else resolvedAnswer = "";
      }

      const rawPoints = Number(item.points);
      const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints) : 0;

      const pageIdx = Math.max(0, Math.min(pageFiles.length - 1, (Number(item.pageNumber) || 1) - 1));
      const pagePng = pageFiles[pageIdx];

      let imageUrl: string | undefined;
      let croppedAreaImageUrl: string | undefined;
      let optionImages: (string | null)[] | undefined;

      if (pagePng && isValidBox(item.diagramBox)) {
        imageUrl = await cropNormalizedRegion(pagePng, item.diagramBox, 10);
        if (imageUrl) croppedRegionsCount += 1;
      }

      const rawOptBoxes = Array.isArray(item.optionBoxStrings)
        ? item.optionBoxStrings.map((s: any) => {
            if (Array.isArray(s)) return s;
            const parts = String(s || "")
              .split(/[,\s]+/)
              .map((n) => Number(n.trim()))
              .filter((n) => Number.isFinite(n));
            return parts.length === 4 ? parts : null;
          })
        : Array.isArray(item.optionBoxes)
        ? item.optionBoxes
        : [];

      if (pagePng && rawOptBoxes.length > 0 && cleanedOptions.length > 0) {
        const croppedOptImgs: (string | null)[] = [];
        for (let oIdx = 0; oIdx < cleanedOptions.length; oIdx++) {
          const oBox = rawOptBoxes[oIdx];
          if (isValidBox(oBox)) {
            const croppedOpt = await cropNormalizedRegion(pagePng, oBox, 8);
            if (croppedOpt) croppedRegionsCount += 1;
            croppedOptImgs.push(croppedOpt || null);
          } else {
            croppedOptImgs.push(null);
          }
        }
        if (croppedOptImgs.some(Boolean)) {
          optionImages = croppedOptImgs;
        }
      }

      const ocrFailed = Boolean(item.ocrFailed) || (!String(item.question || "").trim() && Boolean(pagePng));
      if (ocrFailed && pagePng) {
        const cropBox: [number, number, number, number] = isValidBox(item.questionBox)
          ? item.questionBox
          : [50, 40, 950, 960];
        croppedAreaImageUrl = await cropNormalizedRegion(pagePng, cropBox, 16);
        if (croppedAreaImageUrl) croppedRegionsCount += 1;
        if (!imageUrl && croppedAreaImageUrl) {
          imageUrl = croppedAreaImageUrl;
        }
      }

      const finalOptions =
        qType === "multiple_choice"
          ? cleanedOptions
          : qType === "true_false"
          ? ["Benar", "Salah"]
          : undefined;

      const flags = buildQuestionReviewFlags({
        type: qType,
        question: String(item.question || "").trim(),
        options: finalOptions,
        optionImages,
        correctAnswer: resolvedAnswer,
        points,
        imageUrl,
        croppedAreaImageUrl,
        ocrFailed,
      });

      questions.push({
        id: `q-pdf-${nowTs}-${idx + 1}`,
        number: Number(item.number) || idx + 1,
        type: qType,
        question: formatAllMathToUnicode(String(item.question || "").trim()),
        richHtml: item.richHtml && String(item.richHtml).trim() ? String(item.richHtml).trim() : undefined,
        options: finalOptions ? finalOptions.map((opt: string) => formatAllMathToUnicode(opt)) : undefined,
        optionImages,
        correctAnswer: formatAllMathToUnicode(resolvedAnswer),
        explanation: formatAllMathToUnicode(String(item.explanation || "").trim()),
        points,
        subject,
        topic: String(item.topic || subject).trim(),
        grade,
        cognitiveLevel: validCognitive.has(item.cognitiveLevel) ? item.cognitiveLevel : "C3 (Menerapkan)",
        difficulty: validDifficulty.has(item.difficulty) ? item.difficulty : "Sedang",
        approvedByTeacher: false,
        imageUrl,
        imageCaption: item.imageCaption ? String(item.imageCaption).trim() : undefined,
        needsReview: flags.needsReview,
        reviewReasons: flags.reviewReasons,
        croppedAreaImageUrl,
        sourceOrder: idx + 1,
        sourceFormat,
      });
    }

    return {
      questions,
      sourceFormat,
      pageCount,
      modelUsed,
      croppedRegionsCount,
    };
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
