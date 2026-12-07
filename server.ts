import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import * as XLSX from "xlsx";
import mammoth from "mammoth";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  // Create Gemini AI client directly from server Secrets (process.env.GEMINI_API_KEY)
  const getGeminiClient = () => {
    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY belum dikonfigurasi pada panel Settings > Secrets.");
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  const sanitizeSvgToDataUrl = (rawSvg: string): string => {
    let svg = (rawSvg || "").trim();
    const svgMatch = svg.match(/<svg[\s\S]*<\/svg>/i);
    if (svgMatch) {
      svg = svgMatch[0];
    }
    if (!svg.toLowerCase().includes("<svg")) {
      throw new Error("Respons AI tidak menghasilkan SVG yang valid.");
    }
    svg = svg
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, "")
      .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
      .replace(/javascript:/gi, "");
    if (!/xmlns=/.test(svg)) {
      svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  };

  const extractBase64Payload = (raw: string): { mimeFromUri: string; base64: string; buffer: Buffer } => {
    const trimmed = (raw || "").trim();
    const match = trimmed.match(/^data:([^,;]*)(?:;[^,]*)?;base64,(.*)$/is);
    const mimeFromUri = match ? (match[1] || "").trim().toLowerCase() : "";
    const base64 = (match ? match[2] : trimmed).replace(/\s+/g, "");
    const buffer = base64 ? Buffer.from(base64, "base64") : Buffer.alloc(0);
    return { mimeFromUri, base64, buffer };
  };

  const isPdfBuffer = (buf: Buffer): boolean => {
    if (!buf || buf.length < 5) return false;
    return buf.subarray(0, Math.min(buf.length, 1024)).toString("latin1").includes("%PDF-");
  };

  const extractReadableTextFromLegacyDoc = (buf: Buffer): string => {
    const asUtf8 = buf.toString("utf8");
    // HTML / XML / MHTML / plain text disguised as .doc
    if (/<html|<table|<tr|<td|<\?xml/i.test(asUtf8)) {
      return asUtf8
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<\/(tr|p|div|li|h[1-6])>/gi, "\n")
        .replace(/<\/(td|th)>/gi, "\t")
        .replace(/<[^>]+>/g, " ")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    // RTF disguised as .doc
    if (asUtf8.trimStart().startsWith("{\\rtf")) {
      return asUtf8
        .replace(/\\par[d]?/g, "\n")
        .replace(/\\tab/g, "\t")
        .replace(/\\[a-z]+-?\d*\s?/gi, "")
        .replace(/[{}]/g, "")
        .trim();
    }
    // Binary OLE2 .doc: extract UTF-16LE & ASCII printable runs
    const utf16Text = buf.toString("utf16le");
    const utf16Runs = (utf16Text.match(/[\w\s@.,:;()\-/+]{5,}/g) || [])
      .map((s) => s.trim())
      .filter((s) => /[a-zA-Z0-9]{3,}/.test(s));
    const asciiText = buf.toString("latin1");
    const asciiRuns = (asciiText.match(/[A-Za-z0-9@._\-,\t :/()]{6,}/g) || [])
      .map((s) => s.trim())
      .filter((s) => /[a-zA-Z0-9]{3,}/.test(s) && !/Microsoft|Word\.Document|Root Entry|SummaryInformation/i.test(s));
    return [...utf16Runs, ...asciiRuns].join("\n").slice(0, 60000).trim();
  };

  // API endpoint for generating exam questions using Gemini AI
  app.post("/api/gemini/generate-questions", async (req, res) => {
    try {
      const { subject, grade, topic, difficulty, count, questionTypes } = req.body;

      const prompt = `Generate ${count || 5} school examination questions for subject "${subject}", grade "${grade}", topic "${topic}", difficulty "${difficulty}". 
      Allowed question types to include: ${questionTypes?.join(", ") || "multiple_choice, essay"}.
      
      Return valid JSON matching this schema:
      Array of objects where each object has:
      - id (string)
      - type ("multiple_choice" or "essay" or "true_false")
      - question (string)
      - options (array of 4 strings, only for multiple_choice or true_false)
      - correctAnswer (string, the correct option or model answer for essay)
      - explanation (string, explanation of the correct answer)
      - points (number, default 10)
      `;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction: "You are an expert Indonesian school curriculum question bank generator and educator. Output strict JSON only.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                type: { type: Type.STRING, description: "multiple_choice, essay, or true_false" },
                question: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "4 options for multiple choice or 2 for true_false, empty for essay"
                },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING },
                points: { type: Type.INTEGER }
              },
            }
          }
        },
      });

      const text = response.text || "[]";
      const questions = JSON.parse(text);

      res.json({ success: true, questions });
    } catch (error: any) {
      console.error("Gemini AI question generation error:", error);
      res.status(500).json({ 
        success: false, 
        error: error.message || "Gagal memproses pembuatan soal." 
      });
    }
  });

  // API endpoint for extracting ALL questions, answers, and points/weights from an uploaded PDF file
  app.post("/api/gemini/parse-pdf-questions", async (req, res) => {
    try {
      const { pdfBase64, fileName, subject, grade } = req.body || {};

      if (!pdfBase64 || typeof pdfBase64 !== "string") {
        return res.status(400).json({
          success: false,
          error: "File PDF wajib diunggah dan tidak boleh kosong.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "GEMINI_API_KEY belum dikonfigurasi pada Secrets server sehingga pembacaan PDF tidak dapat dijalankan.",
        });
      }

      const { base64: cleanBase64, buffer: pdfBuffer } = extractBase64Payload(pdfBase64);
      if (!cleanBase64 || pdfBuffer.length === 0 || !isPdfBuffer(pdfBuffer)) {
        return res.status(400).json({
          success: false,
          error: "File PDF kosong, rusak, atau bukan dokumen PDF yang valid.",
        });
      }

      const prompt = `Baca dan ekstrak SELURUH butir soal dari file PDF ujian "${fileName || "soal-ujian.pdf"}" (Mata Pelajaran: "${subject || "Umum"}", Kelas: "${grade || "SMA"}").
Aturan ekstraksi wajib:
1. Ekstrak SEMUA soal yang ada di seluruh halaman PDF tanpa terlewat.
2. Kenali jenis soal dengan tepat: "multiple_choice", "essay", "true_false", atau "fill_blank".
3. Untuk pilihan ganda, masukkan seluruh opsi jawaban ke array "options" (tanpa mengulang huruf awalan A./B./C./D. jika sudah jelas, atau bersih dan rapi). Untuk esai/isian kosongkan array "options" ([]).
4. Ekstrak kunci jawaban ("correctAnswer"). Jika kunci jawaban tertera di PDF, gunakan kunci tersebut (untuk pilihan ganda, nilai "correctAnswer" HARUS sama persis dengan salah satu string di "options"). Jika PDF belum menyertakan kunci jawaban, tentukan jawaban yang paling benar secara akademis dan tulis pembahasannya di "explanation".
5. Ekstrak bobot/poin/skor tiap soal ("points") jika tertera di naskah PDF (misal: "Bobot 20", "(15 poin)", "Skor: 5"). Jika tidak tertulis eksplisit di PDF, berikan bobot proporsional yang masuk akal (misal 10 untuk pilihan ganda/benar-salah, 20 untuk uraian/esai).
6. Tentukan "cognitiveLevel" dari pilihan: "C1 (Mengingat)", "C2 (Memahami)", "C3 (Menerapkan)", "C4 (Menganalisis)", "C5 (Mengevaluasi)", "C6 (Mencipta)".
7. Tentukan "difficulty" dari pilihan: "Mudah", "Sedang", "Sulit".
8. Jika teks soal merujuk pada gambar, grafik, tabel, bangun ruang, atau diagram (misal "Perhatikan gambar berikut"), set "needsIllustration": true dan isi "illustrationHint" dengan deskripsi visual diagram yang sesuai dengan soal tersebut agar dapat dibuatkan gambar otomatisnya.`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: cleanBase64,
            },
          },
          prompt,
        ],
        config: {
          systemInstruction:
            "Anda adalah sistem OCR & parser naskah ujian sekolah Indonesia yang sangat teliti. Ekstrak setiap soal, opsi, kunci jawaban, pembahasan, dan bobot poin ke dalam JSON sesuai skema.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                number: { type: Type.INTEGER },
                type: { type: Type.STRING, description: "multiple_choice, essay, true_false, or fill_blank" },
                question: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING },
                points: { type: Type.INTEGER },
                topic: { type: Type.STRING },
                cognitiveLevel: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                needsIllustration: { type: Type.BOOLEAN },
                illustrationHint: { type: Type.STRING },
              },
              required: ["type", "question", "correctAnswer", "points"],
            },
          },
        },
      });

      const rawText = response.text || "[]";
      const parsed = JSON.parse(rawText);

      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(422).json({
          success: false,
          error: "Tidak ada butir soal yang berhasil terdeteksi dari file PDF tersebut. Pastikan PDF berisi teks soal yang dapat dibaca.",
        });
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

      const normalizedQuestions = parsed.map((item: any, idx: number) => {
        const qType = validTypes.has(item.type) ? item.type : Array.isArray(item.options) && item.options.length > 0 ? "multiple_choice" : "essay";
        const cleanedOptions = Array.isArray(item.options)
          ? item.options.map((opt: any) => String(opt).trim()).filter(Boolean)
          : [];

        let resolvedAnswer = String(item.correctAnswer || "").trim();
        if (qType === "multiple_choice" && cleanedOptions.length > 0) {
          const exactMatch = cleanedOptions.find((o: string) => o.toLowerCase() === resolvedAnswer.toLowerCase());
          if (exactMatch) {
            resolvedAnswer = exactMatch;
          } else {
            // Handle single letter answer key like "A", "B", "C", "D", "E"
            const letterMatch = resolvedAnswer.match(/^([A-Ea-e])(?:[\.\)\s]|$)/);
            if (letterMatch) {
              const optionIdx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
              if (cleanedOptions[optionIdx]) {
                resolvedAnswer = cleanedOptions[optionIdx];
              }
            }
          }
        } else if (qType === "true_false") {
          const tfOpts = cleanedOptions.length >= 2 ? cleanedOptions : ["Benar", "Salah"];
          const matchedTf = tfOpts.find((o: string) => o.toLowerCase() === resolvedAnswer.toLowerCase());
          resolvedAnswer = matchedTf || tfOpts[0];
        }

        const rawPoints = Number(item.points);
        const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.round(rawPoints) : qType === "essay" ? 20 : 10;

        return {
          id: `q-pdf-${Date.now()}-${idx + 1}`,
          type: qType,
          question: String(item.question || "").trim(),
          options: qType === "multiple_choice" || qType === "true_false" ? (cleanedOptions.length > 0 ? cleanedOptions : ["Benar", "Salah"]) : undefined,
          correctAnswer: resolvedAnswer || (cleanedOptions[0] || "Lihat pembahasan kunci jawaban."),
          explanation: String(item.explanation || "Diekstrak otomatis dari naskah soal PDF.").trim(),
          points,
          subject: subject || "Umum",
          topic: String(item.topic || subject || "Materi PDF").trim(),
          grade: grade || "XII",
          cognitiveLevel: validCognitive.has(item.cognitiveLevel) ? item.cognitiveLevel : "C3 (Menerapkan)",
          difficulty: validDifficulty.has(item.difficulty) ? item.difficulty : "Sedang",
          needsIllustration: Boolean(item.needsIllustration),
          illustrationHint: item.illustrationHint ? String(item.illustrationHint) : undefined,
          approvedByTeacher: false,
        };
      });

      res.json({ success: true, questions: normalizedQuestions });
    } catch (error: any) {
      console.error("Gemini PDF parse error:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Gagal membaca dan mengekstrak soal dari file PDF.",
      });
    }
  });

  // API endpoint for generating an educational SVG illustration matching a question
  app.post("/api/gemini/generate-question-image", async (req, res) => {
    try {
      const { questionText, subject, topic, hint } = req.body || {};

      if (!questionText || typeof questionText !== "string" || !questionText.trim()) {
        return res.status(400).json({
          success: false,
          error: "Teks soal wajib diisi sebelum membuat gambar otomatis.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "GEMINI_API_KEY belum dikonfigurasi pada Secrets server sehingga pembuatan gambar otomatis tidak dapat dijalankan.",
        });
      }

      const prompt = `Buatlah gambar ilustrasi atau diagram edukatif dalam format SVG yang bersih, akurat, dan mudah dibaca siswa untuk mendampingi soal ujian sekolah berikut:

Mata Pelajaran: ${subject || "Umum"}
Topik: ${topic || "-"}
Teks Soal: """${questionText.trim()}"""
${hint ? `Petunjuk Gambar: ${hint}` : ""}

Ketentuan wajib SVG:
- Gunakan viewBox="0 0 640 340" dan background persegi panjang penuh berwarna cerah (#F8FAFC atau #FFFFFF) agar kontras jelas di mode terang maupun gelap.
- Gambar harus benar-benar merepresentasikan isi soal (misalnya diagram geometri dengan label sisi/sudut/angka yang tepat, grafik fungsi dengan sumbu X/Y dan titik penting, rangkaian listrik, struktur sel/biologi, gaya fisika dengan vektor panah, peta konsep, atau ilustrasi kontekstual soal).
- Gunakan tipografi SVG yang rapi (font-family="sans-serif"), warna palet sekolah yang harmonis (#1B3644, #0D9488, #2563EB, #D97706, #DC2626), garis tegas, panah/label terbaca, dan tanpa teks bertumpuk.
- JANGAN menyertakan tag <script>, event handler, atau URL eksternal.`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Anda adalah ilustrator buku pelajaran dan pembuat diagram sains/matematika profesional. Kembalikan JSON berisi kode SVG murni dan caption singkat dalam Bahasa Indonesia.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              svgCode: { type: Type.STRING, description: "Valid standalone <svg viewBox='0 0 640 340' ...>...</svg> markup" },
              caption: { type: Type.STRING, description: "Short Indonesian caption describing the diagram" },
            },
            required: ["svgCode", "caption"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      const imageUrl = sanitizeSvgToDataUrl(parsed.svgCode);

      res.json({
        success: true,
        imageUrl,
        caption: String(parsed.caption || "Ilustrasi diagram soal otomatis").trim(),
      });
    } catch (error: any) {
      console.error("Gemini question image generation error:", error);
      res.status(500).json({
        success: false,
        error: error.message || "Gagal membuat gambar ilustrasi otomatis untuk soal.",
      });
    }
  });

  // API endpoint for parsing teacher and student roster files (PDF, Word doc, Excel, CSV, text) using Gemini multimodal
  app.post("/api/gemini/parse-users-file", async (req, res) => {
    try {
      const { fileBase64, fileName, mimeType, role } = req.body || {};

      if (!fileBase64 || typeof fileBase64 !== "string") {
        return res.status(400).json({
          success: false,
          error: "File data guru/siswa wajib diunggah.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "GEMINI_API_KEY belum dikonfigurasi pada Secrets server.",
        });
      }

      const { mimeFromUri, base64: cleanBase64, buffer: fileBuffer } = extractBase64Payload(fileBase64);
      if (!cleanBase64 || fileBuffer.length === 0) {
        return res.status(400).json({
          success: false,
          error: "File yang diunggah kosong atau rusak. Silakan pilih ulang file yang valid.",
        });
      }

      const ext = path.extname(String(fileName || "")).toLowerCase();
      const resolvedMime = (mimeType || mimeFromUri || "").toLowerCase();

      const prompt = `Ekstrak daftar akun ${role === 'teacher' ? 'Guru' : 'Siswa'} dari dokumen "${fileName || "data-pengguna"}" secara teliti.
Untuk setiap orang, ekstrak:
- name (string, nama lengkap)
- email (string, email valid atau buatkan email sekolah jika tidak ada)
- nip (string, untuk guru, kosongkan jika siswa)
- nisn (string, untuk siswa, kosongkan jika guru)
- className (string, untuk siswa misal "XII MIPA 1", kosongkan jika guru)
- phone (string, opsional)
- password (string, default "guru123" untuk guru atau "siswa123" untuk siswa jika tidak tertulis).

Keluarkan hasil sebagai JSON array objek.`;

      let geminiContents: any;

      const isSpreadsheetFile =
        [".xlsx", ".xls", ".xlsm", ".xlsb", ".ods", ".csv"].includes(ext) ||
        resolvedMime.includes("spreadsheet") ||
        resolvedMime.includes("excel") ||
        resolvedMime === "text/csv";
      const isDocxFile =
        ext === ".docx" ||
        resolvedMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const isLegacyDocFile = ext === ".doc" || resolvedMime === "application/msword";
      const isImageFile =
        [".png", ".jpg", ".jpeg", ".webp"].includes(ext) ||
        ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(resolvedMime);
      const isTextFile = [".txt", ".tsv", ".json"].includes(ext) || (resolvedMime.startsWith("text/") && !isSpreadsheetFile);
      const isPdfFile =
        ext === ".pdf" ||
        isPdfBuffer(fileBuffer) ||
        (!isSpreadsheetFile && !isDocxFile && !isLegacyDocFile && !isImageFile && !isTextFile && resolvedMime === "application/pdf");

      if (isPdfFile) {
        if (!isPdfBuffer(fileBuffer)) {
          return res.status(400).json({
            success: false,
            error: "File PDF kosong atau formatnya rusak. Pastikan file benar-benar dokumen PDF yang valid.",
          });
        }
        geminiContents = [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: cleanBase64,
            },
          },
          prompt,
        ];
      } else if (isImageFile) {
        const imgMime =
          ext === ".png" || resolvedMime === "image/png"
            ? "image/png"
            : ext === ".webp" || resolvedMime === "image/webp"
            ? "image/webp"
            : "image/jpeg";
        geminiContents = [
          {
            inlineData: {
              mimeType: imgMime,
              data: cleanBase64,
            },
          },
          prompt,
        ];
      } else if (isSpreadsheetFile) {
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const sheetTexts = workbook.SheetNames.map((sheetName) => {
          const sheet = workbook.Sheets[sheetName];
          const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
          return `=== Sheet: ${sheetName} ===\n${csv}`;
        })
          .join("\n\n")
          .trim();

        if (!sheetTexts) {
          return res.status(422).json({
            success: false,
            error: "File Excel/CSV tidak berisi data baris yang terbaca.",
          });
        }

        geminiContents = `${prompt}\n\nBerikut isi tabel dari file "${fileName || "spreadsheet"}":\n\n${sheetTexts.slice(0, 120000)}`;
      } else if (isDocxFile) {
        const docResult = await mammoth.extractRawText({ buffer: fileBuffer });
        const extractedText = (docResult.value || "").trim();
        if (!extractedText) {
          return res.status(422).json({
            success: false,
            error: "Dokumen Word (.docx) tidak berisi teks yang dapat dibaca.",
          });
        }
        geminiContents = `${prompt}\n\nBerikut isi dokumen Word "${fileName || "dokumen.docx"}":\n\n${extractedText.slice(0, 120000)}`;
      } else if (isLegacyDocFile) {
        let extractedText = "";
        try {
          const docResult = await mammoth.extractRawText({ buffer: fileBuffer });
          extractedText = (docResult.value || "").trim();
        } catch {
          extractedText = extractReadableTextFromLegacyDoc(fileBuffer);
        }
        if (!extractedText || extractedText.length < 5) {
          return res.status(422).json({
            success: false,
            error: "File .doc biner lama tidak memiliki teks yang bisa dibaca. Silakan simpan ulang sebagai .docx, .xlsx, .csv, atau .pdf.",
          });
        }
        geminiContents = `${prompt}\n\nBerikut isi dokumen "${fileName || "dokumen.doc"}":\n\n${extractedText.slice(0, 120000)}`;
      } else if (isTextFile) {
        const plainText = fileBuffer.toString("utf8").trim();
        if (!plainText) {
          return res.status(422).json({
            success: false,
            error: "File teks yang diunggah kosong.",
          });
        }
        geminiContents = `${prompt}\n\nBerikut isi file "${fileName || "data.txt"}":\n\n${plainText.slice(0, 120000)}`;
      } else {
        // Fallback: try reading as spreadsheet/text before failing cleanly
        const plainFallback = fileBuffer.toString("utf8").trim();
        if (!plainFallback || /\uFFFD{5,}/.test(plainFallback)) {
          return res.status(400).json({
            success: false,
            error: `Format file "${ext || resolvedMime || "tidak dikenal"}" tidak didukung. Gunakan file PDF, Word (.docx), Excel (.xlsx/.xls), CSV, atau TXT.`,
          });
        }
        geminiContents = `${prompt}\n\nBerikut isi file "${fileName || "data"}":\n\n${plainFallback.slice(0, 120000)}`;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: geminiContents,
        config: {
          systemInstruction: "Anda adalah sistem ekstraksi data roster sekolah Indonesia. Ekstrak nama, email, nip/nisn, dan kelas ke dalam JSON array.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                email: { type: Type.STRING },
                nip: { type: Type.STRING },
                nisn: { type: Type.STRING },
                className: { type: Type.STRING },
                phone: { type: Type.STRING },
                password: { type: Type.STRING },
              },
              required: ["name"],
            },
          },
        },
      });

      const rawText = response.text || "[]";
      const parsed = JSON.parse(rawText);

      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(422).json({
          success: false,
          error: "Tidak ada data pengguna yang berhasil diekstrak dari file tersebut.",
        });
      }

      const normalizedUsers = parsed.map((item: any, idx: number) => ({
        id: `usr-imp-${Date.now()}-${idx + 1}`,
        name: String(item.name || "").trim(),
        email: String(item.email || `${String(item.name || "user").toLowerCase().replace(/[^a-z0-9]/g, "")}@sekolah.sch.id`).trim(),
        role: role || "student",
        nip: role === 'teacher' ? String(item.nip || `NIP-${Date.now()}-${idx}`).trim() : undefined,
        nisn: role === 'student' ? String(item.nisn || `NISN-${Date.now()}-${idx}`).trim() : undefined,
        className: role === 'student' ? String(item.className || "XII MIPA 1").trim() : undefined,
        phone: item.phone ? String(item.phone) : undefined,
        password: item.password ? String(item.password) : role === 'teacher' ? 'guru123' : 'siswa123',
        status: "active",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
      }));

      res.json({ success: true, users: normalizedUsers });
    } catch (err: any) {
      console.error("Parse users file error:", err);
      res.status(500).json({ success: false, error: err.message || "Gagal memproses file data pengguna." });
    }
  });

  // Read-only secrets configuration status (booleans only, never exposes secret values)
  app.get("/api/secrets/status", (_req, res) => {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
    res.json({
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      supabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
    });
  });

  // Optional default Supabase config from server environment variables / Secrets
  app.get("/api/supabase/env", (_req, res) => {
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
    const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
    res.json({
      url,
      anonKey,
      fromSecret: Boolean(url && anonKey),
    });
  });

  // Vite middleware for development
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });

  app.use(vite.middlewares);

  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
