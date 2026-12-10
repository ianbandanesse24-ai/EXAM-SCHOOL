import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { parseWordDocumentBuffer, isZipBuffer, isLegacyDocBuffer } from "./server/docQuestionParser";
import { parsePdfQuestionsMultimodal } from "./server/pdfQuestionParser";
import { generateWordQuestionTemplateBuffer } from "./server/wordTemplate";
import { formatAllMathToUnicode } from "./server/mathToUnicode";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "60mb" }));
  app.use(express.raw({ type: "application/octet-stream", limit: "30mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Persistent non-destructive server-side JSON storage for registered schools, policies, users, exams, etc.
  const DATA_DIR = path.join(__dirname, "data");
  const STATE_FILE_PATH = path.join(DATA_DIR, "app-state.json");

  const ensureDataDir = async () => {
    try {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    } catch {
      // ignore if exists
    }
  };

  const readPersistedDiskState = async (): Promise<Record<string, any> | null> => {
    try {
      const raw = await fs.promises.readFile(STATE_FILE_PATH, "utf8");
      if (!raw.trim()) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const mergeByIdNonDestructive = (existingArr: any[], incomingArr: any[]): any[] => {
    const map = new Map<string, any>();
    for (const item of Array.isArray(existingArr) ? existingArr : []) {
      if (item && item.id) map.set(String(item.id), item);
    }
    for (const item of Array.isArray(incomingArr) ? incomingArr : []) {
      if (item && item.id) {
        const prev = map.get(String(item.id));
        map.set(String(item.id), prev ? { ...prev, ...item } : item);
      }
    }
    return Array.from(map.values());
  };

  const writePersistedDiskState = async (incoming: Record<string, any>): Promise<Record<string, any>> => {
    await ensureDataDir();
    const existing = (await readPersistedDiskState()) || {};

    const replaceAllowedKeys = [
      "tenants",
      "users",
      "masterClasses",
      "questions",
      "exams",
      "remedials",
    ];
    const mergeOnlyKeys = [
      "attempts",
      "violations",
      "auditLogs",
    ];

    const replaceCollections = Boolean(incoming.__replaceCollections);
    const merged: Record<string, any> = { ...existing };

    for (const key of replaceAllowedKeys) {
      if (Array.isArray(incoming[key])) {
        merged[key] = replaceCollections
          ? incoming[key]
          : mergeByIdNonDestructive(existing[key] || [], incoming[key]);
      }
    }

    for (const key of mergeOnlyKeys) {
      if (Array.isArray(incoming[key])) {
        merged[key] = mergeByIdNonDestructive(existing[key] || [], incoming[key]);
      }
    }

    if (incoming.settings && typeof incoming.settings === "object") {
      merged.settings = { ...(existing.settings || {}), ...incoming.settings };
    }

    if (incoming.aiPolicy && typeof incoming.aiPolicy === "object") {
      merged.aiPolicy = { ...(existing.aiPolicy || {}), ...incoming.aiPolicy };
    }

    if (incoming.teacherDrafts && typeof incoming.teacherDrafts === "object") {
      merged.teacherDrafts = {
        ...(existing.teacherDrafts || {}),
        ...incoming.teacherDrafts,
      };
    }

    merged.updatedAt = new Date().toISOString();

    const tmpPath = `${STATE_FILE_PATH}.tmp`;
    await fs.promises.writeFile(tmpPath, JSON.stringify(merged, null, 2), "utf8");
    await fs.promises.rename(tmpPath, STATE_FILE_PATH);
    return merged;
  };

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

  // Runtime Context Caching & Code Execution Configuration & Metrics (persisted in app-state.json)
  let contextCachingConfig = {
    enabled: true,
    defaultTtlSeconds: 3600, // 1 hour default TTL
    aiRateLimitRpm: 120,
    codeExecutionEnabled: true,
  };

  const initialDiskState = await readPersistedDiskState();
  if (initialDiskState?.aiPolicy) {
    if (typeof initialDiskState.aiPolicy.enabled === "boolean") {
      contextCachingConfig.enabled = initialDiskState.aiPolicy.enabled;
    }
    if (Number.isFinite(Number(initialDiskState.aiPolicy.defaultTtlSeconds))) {
      contextCachingConfig.defaultTtlSeconds = Number(initialDiskState.aiPolicy.defaultTtlSeconds);
    }
    if (Number.isFinite(Number(initialDiskState.aiPolicy.aiRateLimitRpm))) {
      contextCachingConfig.aiRateLimitRpm = Number(initialDiskState.aiPolicy.aiRateLimitRpm);
    }
    if (typeof initialDiskState.aiPolicy.codeExecutionEnabled === "boolean") {
      contextCachingConfig.codeExecutionEnabled = initialDiskState.aiPolicy.codeExecutionEnabled;
    }
  }

  let contextCacheStats = {
    cacheHits: 0,
    cachedTokensSaved: 0,
    cachesCreated: 0,
    lastHitAt: null as string | null,
  };

  let codeExecutionStats = {
    executionsCount: 0,
    successfulOutputs: 0,
    lastExecutedAt: null as string | null,
  };

  const extractCodeExecutionParts = (response: any) => {
    const parts = response?.candidates?.[0]?.content?.parts || [];
    const executableCodes: Array<{ language: string; code: string }> = [];
    const executionResults: Array<{ outcome: string; output: string }> = [];
    const generatedImages: Array<{ mimeType: string; dataUrl: string }> = [];

    for (const part of parts) {
      if (part?.executableCode?.code) {
        executableCodes.push({
          language: String(part.executableCode.language || "PYTHON"),
          code: String(part.executableCode.code),
        });
      }
      if (part?.codeExecutionResult) {
        executionResults.push({
          outcome: String(part.codeExecutionResult.outcome || "OUTCOME_OK"),
          output: String(part.codeExecutionResult.output || ""),
        });
      }
      if (part?.inlineData?.data && String(part.inlineData.mimeType || "").startsWith("image/")) {
        const mime = String(part.inlineData.mimeType);
        generatedImages.push({
          mimeType: mime,
          dataUrl: `data:${mime};base64,${part.inlineData.data}`,
        });
      }
    }

    if (executableCodes.length > 0 || executionResults.length > 0 || generatedImages.length > 0) {
      codeExecutionStats.executionsCount += Math.max(1, executableCodes.length);
      codeExecutionStats.successfulOutputs += executionResults.filter(
        (r) => r.outcome === "OUTCOME_OK" || !/ERR/i.test(r.outcome)
      ).length;
      codeExecutionStats.lastExecutedAt = new Date().toISOString();
    }

    return { executableCodes, executionResults, generatedImages };
  };

  const recordCacheUsage = (usageMetadata: any) => {
    const cachedTokens = Number(usageMetadata?.cachedContentTokenCount || 0);
    if (cachedTokens > 0) {
      contextCacheStats.cacheHits += 1;
      contextCacheStats.cachedTokensSaved += cachedTokens;
      contextCacheStats.lastHitAt = new Date().toISOString();
    }
    return cachedTokens;
  };

  // High-availability Gemini model fallback priority list.
  // Prioritizes gemini-flash-latest and gemini-3.5-flash which provide generous quotas and high stability,
  // followed by lite and previous stable models.
  const CANDIDATE_GEMINI_MODELS = [
    "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
  ];

  const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const safeParseJson = (rawText: string, fallback: any = []): any => {
    if (!rawText || !rawText.trim()) return fallback;
    let text = rawText.trim();
    if (text.startsWith("```")) {
      text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    }
    try {
      return JSON.parse(text);
    } catch {
      const firstBracket = text.indexOf("[");
      const lastBracket = text.lastIndexOf("]");
      if (firstBracket !== -1 && lastBracket > firstBracket) {
        try {
          return JSON.parse(text.slice(firstBracket, lastBracket + 1));
        } catch {}
      }
      const firstBrace = text.indexOf("{");
      const lastBrace = text.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          return JSON.parse(text.slice(firstBrace, lastBrace + 1));
        } catch {}
      }
      // Attempt repair for truncated JSON array of objects
      if (text.startsWith("[")) {
        const lastObjectClose = text.lastIndexOf("}");
        if (lastObjectClose > 0) {
          try {
            return JSON.parse(text.slice(0, lastObjectClose + 1) + "\n]");
          } catch {}
        }
      }
      return fallback;
    }
  };

  const formatGeminiErrorMessage = (error: any): string => {
    const rawMsg = String(error?.message || error || "");
    const status = error?.status || error?.statusCode;
    const is429 = status === 429 || /RESOURCE_EXHAUSTED|quota|rate-limit|exceeded your current quota|429/i.test(rawMsg);
    const is503 = status === 503 || /503|high demand|overloaded|spikes in demand/i.test(rawMsg);

    if (is503) {
      return "Layanan Gemini AI saat ini sedang mengalami lonjakan beban trafik sementara (503 High Demand). Sistem telah mencoba mengalihkan ke model cadangan. Silakan coba kembali sesaat lagi.";
    }

    if (is429) {
      if (/cached.*storage.*token.*limit|TotalCachedContentStorageTokensPerModelFreeTier/i.test(rawMsg)) {
        return "Kuota penyimpanan Context Caching Gemini pada paket Free Tier telah terlampaui (limit 0 token). Sistem otomatis memproses naskah langsung tanpa cache.";
      }
      const retryMatch = rawMsg.match(/retry in\s*([0-9a-zA-Z\.]+)/i);
      const retryInfo = retryMatch ? ` Silakan coba lagi dalam ${retryMatch[1]}.` : "";
      return `Batas kuota harian Gemini (Free Tier) sedang tercapai (429 Resource Exhausted).${retryInfo} Sistem telah mencoba model alternatif otomatis. Jika seluruh kuota habis, silakan gunakan API Key dengan billing aktif di Google AI Studio atau tunggu reset kuota harian.`;
    }

    if (/API_KEY|unauthorized|permission/i.test(rawMsg)) {
      return "GEMINI_API_KEY belum dikonfigurasi atau tidak memiliki izin akses. Periksa Secrets di Google AI Studio.";
    }

    if (/model.*not found|unsupported/i.test(rawMsg)) {
      return "Model Gemini yang diminta tidak tersedia di akun atau region saat ini.";
    }

    return rawMsg || "Terjadi kendala saat menghubungi layanan Gemini AI.";
  };

  const withTimeout = <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout after ${timeoutMs}ms waiting for ${label}`));
      }, timeoutMs);
      promise
        .then((val) => {
          clearTimeout(timer);
          resolve(val);
        })
        .catch((err) => {
          clearTimeout(timer);
          reject(err);
        });
    });

  const generateContentWithModelFallback = async ({
    ai,
    contents,
    config,
    candidateModels = CANDIDATE_GEMINI_MODELS,
    preferredModel,
    timeoutMs = 90000,
  }: {
    ai: GoogleGenAI;
    contents: any;
    config?: any;
    candidateModels?: string[];
    preferredModel?: string;
    timeoutMs?: number;
  }): Promise<{ response: any; modelUsed: string }> => {
    const modelsToTry: string[] = [];
    if (preferredModel && candidateModels.includes(preferredModel)) {
      modelsToTry.push(preferredModel);
    }
    for (const m of candidateModels) {
      if (!modelsToTry.includes(m)) {
        modelsToTry.push(m);
      }
    }

    let lastError: any = null;
    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents,
              config,
            }),
            timeoutMs,
            model
          );
          return { response, modelUsed: model };
        } catch (err: any) {
          lastError = err;
          const errMsg = String(err?.message || err);
          const is503 = err?.status === 503 || /503|high demand|overloaded|spikes in demand/i.test(errMsg);
          const isNetworkOrFetchErr = /fetch failed|networkerror|load failed|network request failed|err_connection|typeerror/i.test(errMsg);

          // If transient 503 / fetch error and first attempt on this model, wait briefly and retry
          if ((is503 || isNetworkOrFetchErr) && attempt === 0) {
            console.info(`[Gemini Fallback] Model "${model}" mengalami kendala jaringan/demand sementara. Mencoba ulang dalam 1000ms...`);
            await waitMs(1000);
            continue;
          }

          // If thinkingConfig unsupported, retry without thinkingConfig
          if (config?.thinkingConfig && /thinking|unsupported|invalid/i.test(errMsg)) {
            try {
              const { thinkingConfig, ...cleanConfig } = config;
              const response = await withTimeout(
                ai.models.generateContent({
                  model,
                  contents,
                  config: cleanConfig,
                }),
                timeoutMs,
                `${model} (no thinking)`
              );
              return { response, modelUsed: model };
            } catch (err2: any) {
              lastError = err2;
            }
          }

          console.info(`[Gemini Fallback] Model "${model}" dialihkan (${err?.status || errMsg.slice(0, 80)}). Mencoba model cadangan: ${modelsToTry.slice(i + 1).join(", ") || "tidak ada"}`);
          break;
        }
      }
    }

    throw lastError || new Error("Semua model Gemini cadangan tidak dapat diakses saat ini.");
  };

  const formatCacheItem = (c: any) => ({
    name: c.name || "",
    displayName: c.displayName || c.name || "Context Cache",
    model: c.model || "gemini-3.5-flash",
    createTime: c.createTime || null,
    updateTime: c.updateTime || null,
    expireTime: c.expireTime || null,
    totalTokenCount: Number(c.usageMetadata?.totalTokenCount || 0),
  });

  // List active Gemini Context Caches & AI Engine configuration
  app.get("/api/gemini/caches", async (_req, res) => {
    try {
      const apiKey = (process.env.GEMINI_API_KEY || "").trim();
      if (!apiKey) {
        return res.json({
          success: true,
          geminiConfigured: false,
          config: contextCachingConfig,
          stats: contextCacheStats,
          codeExecutionStats,
          caches: [],
        });
      }

      const ai = getGeminiClient();
      const pager = await ai.caches.list({ config: { pageSize: 20 } });
      const items = (pager?.page || []).map(formatCacheItem);

      res.json({
        success: true,
        geminiConfigured: true,
        config: contextCachingConfig,
        stats: contextCacheStats,
        codeExecutionStats,
        caches: items,
      });
    } catch (error: any) {
      console.error("List Gemini caches error:", error);
      res.status(500).json({
        success: false,
        config: contextCachingConfig,
        stats: contextCacheStats,
        codeExecutionStats,
        caches: [],
        error: formatGeminiErrorMessage(error),
      });
    }
  });

  // Toggle Context Caching / Code Execution feature, TTL, or RPM limit (persisted to disk)
  app.post("/api/gemini/caches/config", async (req, res) => {
    const { enabled, defaultTtlSeconds, aiRateLimitRpm, codeExecutionEnabled } = req.body || {};
    if (typeof enabled === "boolean") {
      contextCachingConfig.enabled = enabled;
    }
    if (typeof codeExecutionEnabled === "boolean") {
      contextCachingConfig.codeExecutionEnabled = codeExecutionEnabled;
    }
    if (defaultTtlSeconds !== undefined) {
      const ttl = Number(defaultTtlSeconds);
      if (Number.isFinite(ttl)) {
        contextCachingConfig.defaultTtlSeconds = Math.max(300, Math.min(86400, Math.round(ttl)));
      }
    }
    if (aiRateLimitRpm !== undefined) {
      const rpm = Number(aiRateLimitRpm);
      if (Number.isFinite(rpm) && rpm > 0) {
        contextCachingConfig.aiRateLimitRpm = Math.round(rpm);
      }
    }
    try {
      await writePersistedDiskState({ aiPolicy: contextCachingConfig });
    } catch (err) {
      console.warn("Failed persisting aiPolicy:", err);
    }
    res.json({
      success: true,
      config: contextCachingConfig,
      stats: contextCacheStats,
      codeExecutionStats,
    });
  });

  // Create an explicit Gemini Context Cache from uploaded PDF/Doc/Excel or reference curriculum text
  app.post("/api/gemini/caches", async (req, res) => {
    try {
      if (!contextCachingConfig.enabled) {
        return res.status(400).json({
          success: false,
          error: "Fitur Context Caching sedang dinonaktifkan di pengaturan Developer.",
        });
      }

      const { displayName, subject, grade, textContent, fileBase64, fileName, mimeType, ttlSeconds } = req.body || {};
      const ttl = Math.max(300, Math.min(86400, Math.round(Number(ttlSeconds) || contextCachingConfig.defaultTtlSeconds)));
      const ai = getGeminiClient();

      let cacheContents: any[] = [];
      let label = String(displayName || fileName || `Materi ${subject || "Ujian"} ${grade || ""}`).trim();

      if (fileBase64 && typeof fileBase64 === "string") {
        const { mimeFromUri, base64: cleanBase64, buffer: fileBuffer } = extractBase64Payload(fileBase64);
        if (!cleanBase64 || fileBuffer.length === 0) {
          return res.status(400).json({ success: false, error: "File materi yang diunggah kosong." });
        }
        const ext = path.extname(String(fileName || "")).toLowerCase();
        const resolvedMime = (mimeType || mimeFromUri || "").toLowerCase();

        if (ext === ".pdf" || isPdfBuffer(fileBuffer) || resolvedMime === "application/pdf") {
          if (!isPdfBuffer(fileBuffer)) {
            return res.status(400).json({ success: false, error: "File PDF tidak valid." });
          }
          cacheContents.push({
            inlineData: { mimeType: "application/pdf", data: cleanBase64 },
          });
        } else if ([".xlsx", ".xls", ".xlsm", ".csv", ".ods"].includes(ext) || resolvedMime.includes("spreadsheet") || resolvedMime.includes("excel") || resolvedMime === "text/csv") {
          const wb = XLSX.read(fileBuffer, { type: "buffer" });
          const text = wb.SheetNames.map((s) => `=== ${s} ===\n${XLSX.utils.sheet_to_csv(wb.Sheets[s], { blankrows: false })}`).join("\n\n").trim();
          cacheContents.push({ text: text.slice(0, 400000) });
        } else if (ext === ".docx" || resolvedMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
          const docRes = await mammoth.extractRawText({ buffer: fileBuffer });
          cacheContents.push({ text: (docRes.value || "").trim().slice(0, 400000) });
        } else {
          cacheContents.push({ text: fileBuffer.toString("utf8").trim().slice(0, 400000) });
        }
      }

      if (textContent && typeof textContent === "string" && textContent.trim()) {
        cacheContents.push({ text: textContent.trim().slice(0, 400000) });
      }

      if (cacheContents.length === 0) {
        return res.status(400).json({
          success: false,
          error: "Sediakan teks silabus/materi referensi atau unggah file PDF/dokumen untuk di-cache.",
        });
      }

      const systemInstruction = `Anda adalah sistem penyusun soal ujian sekolah Indonesia untuk mata pelajaran "${subject || "Umum"}" kelas "${grade || "SMA"}". Gunakan konteks materi referensi yang di-cache ini secara akurat untuk mengekstrak soal, menyusun soal HOTS, menentukan bobot poin, dan membuat ilustrasi diagram SVG.`;

      const created = await ai.caches.create({
        model: "gemini-3.5-flash",
        config: {
          displayName: label.slice(0, 120),
          systemInstruction,
          contents: cacheContents,
          ttl: `${ttl}s`,
        },
      });

      contextCacheStats.cachesCreated += 1;

      res.json({
        success: true,
        cache: formatCacheItem(created),
      });
    } catch (error: any) {
      console.error("Create Gemini context cache error:", error);
      const rawMsg = String(error?.message || "");
      const friendlyMsg = /TotalCachedContentStorageTokensPerModelFreeTier|limit=0/i.test(rawMsg)
        ? "Akun Google AI Studio Anda saat ini menggunakan Free Tier yang memiliki kuota limit penyimpanan cache 0 token. Naskah tetap dapat diunggah dan langsung diproses per permintaan tanpa kendala."
        : /too small|minimum|token/i.test(rawMsg)
        ? "Ukuran konten terlalu kecil untuk explicit Context Caching Gemini (minimal sekitar 1.024–2.048 token atau dokumen materi yang lebih panjang)."
        : formatGeminiErrorMessage(error);
      res.status(400).json({
        success: false,
        error: friendlyMsg,
      });
    }
  });

  // Update TTL of an active Context Cache
  app.patch("/api/gemini/caches/ttl", async (req, res) => {
    try {
      const { name, ttlSeconds } = req.body || {};
      if (!name) {
        return res.status(400).json({ success: false, error: "Nama resource cache wajib diisi." });
      }
      const ttl = Math.max(300, Math.min(86400, Math.round(Number(ttlSeconds) || contextCachingConfig.defaultTtlSeconds)));
      const ai = getGeminiClient();
      const updated = await ai.caches.update({
        name: String(name),
        config: { ttl: `${ttl}s` },
      });
      res.json({ success: true, cache: formatCacheItem(updated) });
    } catch (error: any) {
      console.error("Update Gemini cache TTL error:", error);
      res.status(500).json({ success: false, error: formatGeminiErrorMessage(error) });
    }
  });

  // Delete an active Context Cache
  app.delete("/api/gemini/caches", async (req, res) => {
    try {
      const name = String(req.body?.name || req.query?.name || "").trim();
      if (!name) {
        return res.status(400).json({ success: false, error: "Nama resource cache wajib diisi." });
      }
      const ai = getGeminiClient();
      await ai.caches.delete({ name });
      res.json({ success: true });
    } catch (error: any) {
      console.error("Delete Gemini cache error:", error);
      res.status(500).json({ success: false, error: formatGeminiErrorMessage(error) });
    }
  });

  // Dedicated Gemini Code Execution endpoint (runs Python sandbox to solve/verify calculations & logic)
  app.post("/api/gemini/code-execution", async (req, res) => {
    try {
      if (!contextCachingConfig.codeExecutionEnabled) {
        return res.status(400).json({
          success: false,
          error: "Fitur Code Execution sedang dinonaktifkan di pengaturan Developer.",
        });
      }

      const { prompt, questionText, options, subject, grade, cachedContentName } = req.body || {};
      const inputPrompt = String(prompt || questionText || "").trim();
      if (!inputPrompt) {
        return res.status(400).json({
          success: false,
          error: "Masukkan soal atau instruksi perhitungan yang ingin dijalankan via Code Execution.",
        });
      }

      const ai = getGeminiClient();
      const useCache = Boolean(contextCachingConfig.enabled && cachedContentName);
      const fullPrompt = questionText
        ? `Verifikasi perhitungan dan kunci jawaban soal ujian berikut menggunakan Python Code Execution:
Mata Pelajaran: ${subject || "Umum"} (${grade || "SMA"})
Soal: """${String(questionText).trim()}"""
${Array.isArray(options) && options.length > 0 ? `Pilihan Jawaban:\n${options.map((o: string, i: number) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n")}` : ""}

Instruksi:
1. Tulis dan jalankan kode Python untuk menghitung serta memverifikasi jawaban yang paling akurat.
2. Jelaskan langkah penyelesaian secara singkat dalam Bahasa Indonesia dan nyatakan jawaban akhirnya.`
        : `Selesaikan dan verifikasi perhitungan atau analisis berikut menggunakan Python Code Execution dalam Bahasa Indonesia:

${inputPrompt}`;

      const execConfig: any = {
        tools: [{ codeExecution: {} }],
      };
      if (useCache) {
        execConfig.cachedContent = String(cachedContentName);
      } else {
        execConfig.systemInstruction =
          "Anda adalah asisten verifikator soal dan komputasi sains/matematika sekolah Indonesia. Gunakan tool Python codeExecution untuk membuktikan dan menghitung hasil secara eksak, lalu jelaskan hasilnya dalam Bahasa Indonesia.";
      }

      const { response, modelUsed } = await generateContentWithModelFallback({
        ai,
        contents: fullPrompt,
        config: execConfig,
      });

      recordCacheUsage(response.usageMetadata);
      const { executableCodes, executionResults, generatedImages } = extractCodeExecutionParts(response);

      res.json({
        success: true,
        modelUsed,
        answer: (response.text || "").trim(),
        executableCodes,
        executionResults,
        generatedImages,
        stats: codeExecutionStats,
      });
    } catch (error: any) {
      console.error("Gemini Code Execution error:", error);
      res.status(500).json({
        success: false,
        error: formatGeminiErrorMessage(error),
      });
    }
  });

  // Reusable helper: Generate accurate question charts via Python (matplotlib) inside Gemini Code Execution,
  // with SVG fallback if matplotlib PNG output is unavailable or Code Execution is disabled.
  const generateQuestionGraphicWithMatplotlib = async (
    ai: GoogleGenAI,
    params: {
      questionText: string;
      options?: string[];
      correctAnswer?: string;
      explanation?: string;
      subject?: string;
      topic?: string;
      hint?: string;
      cachedContentName?: string;
      useMatplotlib?: boolean;
    }
  ): Promise<{
    imageUrl: string;
    caption: string;
    method: "matplotlib_code_execution" | "svg";
    pythonCode?: string;
    executionOutput?: string;
  }> => {
    const {
      questionText,
      options,
      correctAnswer,
      explanation,
      subject,
      topic,
      hint,
      cachedContentName,
      useMatplotlib = true,
    } = params;

    const useCache = Boolean(contextCachingConfig.enabled && cachedContentName);
    const tryMatplotlib = Boolean(useMatplotlib && contextCachingConfig.codeExecutionEnabled);

    if (tryMatplotlib) {
      const matplotlibPrompt = `Buatlah grafik atau diagram edukatif yang sangat akurat menggunakan Python (matplotlib + numpy) via tool Code Execution untuk mendampingi soal ujian sekolah berikut.

Mata Pelajaran: ${subject || "Umum"}
Topik: ${topic || "-"}
Teks Soal: """${questionText.trim()}"""
${Array.isArray(options) && options.length > 0 ? `Pilihan Jawaban (HANYA untuk referensi konsistensi skala, DILARANG ditampilkan):\n${options.map((o, i) => `- ${o}`).join("\n")}` : ""}
${correctAnswer ? `Kunci Jawaban Internal (HANYA untuk memastikan titik data/kurva cocok dengan soal & jawaban, JANGAN BOCORKAN): ${correctAnswer}` : ""}
${explanation ? `Konteks Pembahasan Internal (JANGAN BOCORKAN ke grafik): ${explanation}` : ""}
${hint ? `Petunjuk Spesifikasi Grafik: ${hint}` : ""}

KETENTUAN WAJIB PYTHON (MATPLOTLIB):
1. HITUNG seluruh titik data, koordinat, kurva, statistik, atau relasi geometri langsung dari kode Python (gunakan numpy/math, jangan mengarang koordinat).
2. WAJIB beri JUDUL grafik yang deskriptif dan jelas menggunakan plt.title(..., fontsize=12, fontweight="bold", pad=12).
3. WAJIB beri LABEL SUMBU X dan SUMBU Y beserta SATUANNYA menggunakan plt.xlabel(...) dan plt.ylabel(...), misalnya "Waktu t (s)", "Kecepatan v (m/s)", "Sumbu x (satuan)", "Frekuensi (siswa)", dll.
4. WAJIB aktifkan GRID yang rapi menggunakan plt.grid(True, linestyle="--", alpha=0.55) (atau sumbu kartesius lengkap dengan tick angka yang terbaca).
5. Gunakan tema cerah berlatar putih bersih (plt.figure(figsize=(7.2, 4.2), dpi=160), facecolor="white"), warna kontras profesional (#1B3644, #0D9488, #2563EB, #D97706), font terbaca, dan simpan/tampilkan grafik dengan plt.tight_layout(), plt.savefig("grafik_soal.png", dpi=160, bbox_inches="tight", facecolor="white"), dan plt.show().
6. ATURAN KERAS ANTI-BOCOR JAWABAN:
   - Grafik HARUS 100% cocok dengan informasi soal dan kunci jawaban.
   - NAMUN DILARANG KERAS menuliskan, menyorot, melingkari, atau memberi label nilai kunci jawaban/hasil akhir yang justru ditanyakan pada soal di judul, legenda, teks anotasi, maupun koordinat penunjuk jawaban! (Contoh: jika soal menanyakan luas/gradien/kecepatan saat t=4s/nilai maksimum/rata-rata, gambar kurva/datanya secara akurat, tetapi JANGAN tulis nilai jawabannya di gambar).
7. Setelah menyimpan/menampilkan gambar, tulis 1 baris keterangan singkat diawali "CAPTION: " tanpa membocorkan jawaban.`;

      try {
        const execConfig: any = {
          tools: [{ codeExecution: {} }],
        };
        if (useCache) {
          execConfig.cachedContent = String(cachedContentName);
        } else {
          execConfig.systemInstruction =
            "Anda adalah ahli visualisasi matematika, sains, dan statistik sekolah Indonesia menggunakan Python matplotlib. Selalu hitung titik data dari kode, sertakan judul, label sumbu, satuan, dan grid yang jelas, pastikan grafik sesuai kunci jawaban, dan JANGAN PERNAH membocorkan jawaban pada grafik.";
        }

        const { response: execResp } = await generateContentWithModelFallback({
          ai,
          contents: matplotlibPrompt,
          config: execConfig,
        });

        recordCacheUsage(execResp.usageMetadata);
        const { executableCodes, executionResults, generatedImages } = extractCodeExecutionParts(execResp);

        if (generatedImages.length > 0) {
          const finalImg = generatedImages[generatedImages.length - 1];
          const respText = (execResp.text || "").trim();
          const captionMatch = respText.match(/CAPTION:\s*(.+)/i);
          const cleanCaption = captionMatch
            ? captionMatch[1].trim()
            : `Grafik ${topic || subject || "Soal Ujian"} (Python Matplotlib)`;

          return {
            imageUrl: finalImg.dataUrl,
            caption: cleanCaption.slice(0, 180),
            method: "matplotlib_code_execution",
            pythonCode: executableCodes.map((c) => c.code).join("\n\n"),
            executionOutput: executionResults.map((r) => r.output).filter(Boolean).join("\n"),
          };
        }
      } catch (matplotlibErr) {
        console.warn("Matplotlib Code Execution fallback to SVG:", matplotlibErr);
      }
    }

    // Fallback SVG generator (when Code Execution is disabled or non-plot diagram did not emit PNG)
    const svgPrompt = `Buatlah gambar ilustrasi atau diagram edukatif dalam format SVG yang bersih, akurat, dan mudah dibaca siswa untuk mendampingi soal ujian sekolah berikut:

Mata Pelajaran: ${subject || "Umum"}
Topik: ${topic || "-"}
Teks Soal: """${questionText.trim()}"""
${correctAnswer ? `Kunci Jawaban Internal (HANYA untuk konsistensi bentuk diagram, DILARANG BOCORKAN ke gambar): ${correctAnswer}` : ""}
${hint ? `Petunjuk Gambar: ${hint}` : ""}

Ketentuan wajib SVG:
- Gunakan viewBox="0 0 640 340" dan background persegi panjang penuh berwarna cerah (#FFFFFF) agar kontras jelas di mode terang maupun gelap.
- Jika berbentuk grafik/koordinat: WAJIB sertakan judul grafik, label sumbu X & Y lengkap dengan satuan, angka skala, dan garis grid tipis (#E2E8F0).
- Gambar harus cocok dengan soal dan kunci jawaban, NAMUN DILARANG KERAS menuliskan atau membocorkan nilai kunci jawaban yang ditanyakan di soal ke dalam gambar.
- Gunakan tipografi SVG yang rapi (font-family="sans-serif"), warna palet sekolah yang harmonis (#1B3644, #0D9488, #2563EB, #D97706, #DC2626), garis tegas, dan tanpa teks bertumpuk.
- JANGAN menyertakan tag <script>, event handler, atau URL eksternal.`;

    const imgConfig: any = {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          svgCode: { type: Type.STRING, description: "Valid standalone <svg viewBox='0 0 640 340' ...>...</svg> markup" },
          caption: { type: Type.STRING, description: "Short Indonesian caption describing the diagram without leaking the answer" },
        },
        required: ["svgCode", "caption"],
      },
    };
    if (useCache) {
      imgConfig.cachedContent = String(cachedContentName);
    } else {
      imgConfig.systemInstruction =
        "Anda adalah ilustrator buku pelajaran dan pembuat diagram sains/matematika profesional. Kembalikan JSON berisi kode SVG murni dan caption singkat dalam Bahasa Indonesia tanpa membocorkan jawaban.";
    }

    const { response: svgResponse } = await generateContentWithModelFallback({
      ai,
      contents: svgPrompt,
      config: imgConfig,
    });

    recordCacheUsage(svgResponse.usageMetadata);
    const parsed = safeParseJson(svgResponse.text || "{}", {});
    const imageUrl = sanitizeSvgToDataUrl(parsed.svgCode);

    return {
      imageUrl,
      caption: String(parsed.caption || "Ilustrasi diagram soal otomatis").trim(),
      method: "svg",
    };
  };

  // API endpoint for generating exam questions using Gemini AI (supports Context Caching, Code Execution & Matplotlib Charts)
  app.post("/api/gemini/generate-questions", async (req, res) => {
    try {
      const {
        subject,
        grade,
        topic,
        difficulty,
        count,
        questionTypes,
        cachedContentName,
        useCodeExecution,
        autoGenerateCharts = true,
      } = req.body;

      const useCache = Boolean(contextCachingConfig.enabled && cachedContentName);
      const shouldRunCodeExec = Boolean(useCodeExecution && contextCachingConfig.codeExecutionEnabled);
      const ai = getGeminiClient();

      let verifiedWorkNotes = "";
      let codeExecutionInfo: {
        usedCodeExecution: boolean;
        executableCodes: Array<{ language: string; code: string }>;
        executionResults: Array<{ outcome: string; output: string }>;
        chartsGenerated: number;
      } = {
        usedCodeExecution: false,
        executableCodes: [],
        executionResults: [],
        chartsGenerated: 0,
      };

      if (shouldRunCodeExec) {
        const verifyPrompt = `Rancang ${count || 5} soal ujian sekolah (${questionTypes?.join(", ") || "multiple_choice, essay"}) untuk mata pelajaran "${subject}", kelas "${grade}", topik "${topic}", tingkat kesulitan "${difficulty}".
Gunakan tool Python Code Execution untuk menghitung, menguji rumus, memverifikasi angka, dan memastikan seluruh kunci jawaban serta pembahasannya 100% akurat secara matematis/logis.
Untuk soal yang cocok disertai grafik/kurva/diagram kuantitatif (misalnya grafik fungsi, kurva gerak/fisika, diagram statistik, kurva kimia/ekonomi), tentukan fungsi/data pastinya dan pastikan grafik tidak membocorkan kunci jawaban.`;

        const execConfig: any = {
          tools: [{ codeExecution: {} }],
        };
        if (useCache) {
          execConfig.cachedContent = String(cachedContentName);
        } else {
          execConfig.systemInstruction =
            "Anda adalah ahli pembuat soal STEM & analitik kurikulum Indonesia. Gunakan tool Python codeExecution untuk menghitung dan memverifikasi setiap soal dan kunci jawabannya secara eksak.";
        }

        const { response: execResp } = await generateContentWithModelFallback({
          ai,
          contents: verifyPrompt,
          config: execConfig,
        });
        recordCacheUsage(execResp.usageMetadata);
        const extracted = extractCodeExecutionParts(execResp);
        verifiedWorkNotes = (execResp.text || "").trim();
        codeExecutionInfo = {
          usedCodeExecution: true,
          executableCodes: extracted.executableCodes,
          executionResults: extracted.executionResults,
          chartsGenerated: 0,
        };
      }

      const prompt = `Generate ${count || 5} school examination questions in Bahasa Indonesia for subject "${subject}", grade "${grade}", topic "${topic}", difficulty "${difficulty}". 
      Allowed question types to include: ${questionTypes?.join(", ") || "multiple_choice, essay"}.
      ${useCache ? "Base the questions accurately on the cached reference material provided in context." : ""}
      ${verifiedWorkNotes ? `\nUse these Python Code-Execution verified calculations and solutions as the exact source of truth:\n"""\n${verifiedWorkNotes.slice(0, 12000)}\n"""\n` : ""}
      
      Important rules for formulas and symbols (MANDATORY):
      - DO NOT use '$' or '$$' for formulas.
      - DO NOT output raw LaTeX codes like \\frac, \\sqrt, \\times, or ^{ }.
      - Write formulas with directly readable Unicode symbols:
        * Powers and indices: x², a³, H₂O, CO₂
        * Operations: × ÷ ± − ≤ ≥ ≠ ≈
        * Radicals & symbols: √ ∛ π θ α β Δ Σ ∠ ° ∞ →
      - Simple fractions written as (a + b)/c with clear parentheses.
      - Put important formulas on dedicated lines.
      - Example: x = (−b ± √(b² − 4ac)) / 2a

      Important rules for graphics/charts:
      - If a question benefits from or refers to a quantitative plot, function graph, kinematics/physics curve, chemistry/economics curve, or statistical chart, set "needsIllustration": true and fill "illustrationHint" with the exact function/data specification, axis labels with units, title, and range (WITHOUT revealing the final answer).
      
      Return valid JSON matching this schema:
      Array of objects where each object has:
      - id (string)
      - type ("multiple_choice" or "essay" or "true_false")
      - question (string)
      - options (array of 4 strings, only for multiple_choice or true_false)
      - correctAnswer (string, the correct option or model answer for essay)
      - explanation (string, explanation of the correct answer)
      - points (number, default 10)
      - needsIllustration (boolean)
      - illustrationHint (string, optional specification for matplotlib plot)
      `;

      const generateConfig: any = {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
              points: { type: Type.INTEGER },
              needsIllustration: { type: Type.BOOLEAN },
              illustrationHint: { type: Type.STRING },
            },
          }
        }
      };

      if (useCache) {
        generateConfig.cachedContent = String(cachedContentName);
      } else {
        generateConfig.systemInstruction =
          "You are an expert Indonesian school curriculum question bank generator and educator. Output strict JSON only. All math must be written using directly readable Unicode without dollar signs or raw LaTeX.";
      }

      const { response, modelUsed } = await generateContentWithModelFallback({
        ai,
        contents: prompt,
        config: generateConfig,
      });

      const cachedTokenCount = recordCacheUsage(response.usageMetadata);
      const text = response.text || "[]";
      let questions: any[] = safeParseJson(text, []);

      if (Array.isArray(questions)) {
        questions = questions.map((q: any) => ({
          ...q,
          question: formatAllMathToUnicode(q.question || ""),
          options: Array.isArray(q.options)
            ? q.options.map((opt: any) => formatAllMathToUnicode(String(opt || "")))
            : q.options,
          correctAnswer: formatAllMathToUnicode(q.correctAnswer || ""),
          explanation: formatAllMathToUnicode(q.explanation || ""),
        }));
      }

      // Automatically build Python (matplotlib) charts for questions that need a graph
      if (Array.isArray(questions) && autoGenerateCharts && contextCachingConfig.codeExecutionEnabled) {
        const enrichedQuestions: any[] = [];
        for (const q of questions) {
          if (q?.needsIllustration && q?.question) {
            try {
              const chartRes = await generateQuestionGraphicWithMatplotlib(ai, {
                questionText: String(q.question),
                options: Array.isArray(q.options) ? q.options : undefined,
                correctAnswer: q.correctAnswer ? String(q.correctAnswer) : undefined,
                explanation: q.explanation ? String(q.explanation) : undefined,
                subject,
                topic,
                hint: q.illustrationHint ? String(q.illustrationHint) : undefined,
                cachedContentName,
                useMatplotlib: true,
              });
              codeExecutionInfo.usedCodeExecution = true;
              if (chartRes.method === "matplotlib_code_execution") {
                codeExecutionInfo.chartsGenerated += 1;
                if (chartRes.pythonCode) {
                  codeExecutionInfo.executableCodes.push({
                    language: "PYTHON",
                    code: chartRes.pythonCode,
                  });
                }
                if (chartRes.executionOutput) {
                  codeExecutionInfo.executionResults.push({
                    outcome: "OUTCOME_OK",
                    output: chartRes.executionOutput,
                  });
                }
              }
              enrichedQuestions.push({
                ...q,
                imageUrl: chartRes.imageUrl,
                imageCaption: chartRes.caption,
                chartPythonCode: chartRes.pythonCode,
              });
            } catch (chartErr) {
              console.warn("Auto matplotlib chart skipped for question:", chartErr);
              enrichedQuestions.push(q);
            }
          } else {
            enrichedQuestions.push(q);
          }
        }
        questions = enrichedQuestions;
      }

      res.json({
        success: true,
        modelUsed,
        questions,
        cacheUsage: {
          usedCache: useCache,
          cachedContentName: useCache ? String(cachedContentName) : null,
          cachedTokenCount,
          totalTokenCount: Number(response.usageMetadata?.totalTokenCount || 0),
        },
        codeExecutionInfo,
      });
    } catch (error: any) {
      console.error("Gemini AI question generation error:", error);
      res.status(500).json({ 
        success: false, 
        error: formatGeminiErrorMessage(error),
      });
    }
  });

  // Downloadable Word (.docx) template for teachers
  app.get("/api/templates/soal-ujian.docx", async (_req, res) => {
    try {
      const buf = await generateWordQuestionTemplateBuffer();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="template-soal-examguard.docx"'
      );
      res.send(buf);
    } catch (error: any) {
      console.error("Generate Word template error:", error);
      res.status(500).json({
        success: false,
        error: "Gagal membuat file template Word (.docx).",
      });
    }
  });

  // Shared handler for unified upload: .docx, .doc (LibreOffice -> .docx), and .pdf (text or scan)
  const handleParseUploadedQuestions = async (req: express.Request, res: express.Response) => {
    try {
      const isBinaryUpload = Buffer.isBuffer(req.body);
      const body = !isBinaryUpload && req.body && typeof req.body === "object" ? req.body : {};

      const decodeHeader = (val: string | string[] | undefined, fallback: string) => {
        const raw = Array.isArray(val) ? val[0] : val;
        if (!raw) return fallback;
        try {
          return decodeURIComponent(String(raw)).trim() || fallback;
        } catch {
          return String(raw).trim() || fallback;
        }
      };

      const fileName = isBinaryUpload
        ? decodeHeader(req.headers["x-file-name"], "naskah-soal")
        : String(body.fileName || "naskah-soal").trim();
      const subject = isBinaryUpload
        ? decodeHeader(req.headers["x-subject"], "Umum")
        : String(body.subject || "Umum").trim();
      const grade = isBinaryUpload
        ? decodeHeader(req.headers["x-grade"], "XII")
        : String(body.grade || "XII").trim();

      let mimeFromUri = "";
      let cleanBase64 = "";
      let fileBuffer: Buffer;

      if (isBinaryUpload) {
        fileBuffer = req.body as Buffer;
        cleanBase64 = fileBuffer.length > 0 && fileBuffer.length <= 15 * 1024 * 1024 ? fileBuffer.toString("base64") : "";
      } else {
        const fileBase64 = body.fileBase64 || body.pdfBase64;
        if (!fileBase64 || typeof fileBase64 !== "string") {
          return res.status(400).json({
            success: false,
            error: "File soal (.docx, .doc, atau .pdf) wajib diunggah dan tidak boleh kosong.",
          });
        }
        const extracted = extractBase64Payload(fileBase64);
        mimeFromUri = extracted.mimeFromUri;
        cleanBase64 = extracted.base64;
        fileBuffer = extracted.buffer;
      }

      const MAX_BYTES = 25 * 1024 * 1024;
      if (!fileBuffer || fileBuffer.length === 0) {
        return res.status(400).json({
          success: false,
          error: "File yang diunggah kosong atau rusak. Silakan pilih file yang valid.",
        });
      }
      if (fileBuffer.length > MAX_BYTES) {
        return res.status(413).json({
          success: false,
          error: `Ukuran file (${(fileBuffer.length / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimal 25 MB.`,
        });
      }

      const bodyMime = !isBinaryUpload ? String(body.mimeType || "").toLowerCase() : "";
      const ext = path.extname(fileName).toLowerCase();
      const isImage =
        [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"].includes(ext) ||
        mimeFromUri.startsWith("image/") ||
        bodyMime.startsWith("image/");
      const isPdf = !isImage && (ext === ".pdf" || mimeFromUri === "application/pdf" || isPdfBuffer(fileBuffer));
      const isDocx =
        !isImage &&
        (ext === ".docx" ||
          mimeFromUri === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
          isZipBuffer(fileBuffer));
      const isDoc =
        !isImage &&
        (ext === ".doc" ||
          mimeFromUri === "application/msword" ||
          (!isPdf && !isDocx && isLegacyDocBuffer(fileBuffer)));

      if (!isPdf && !isDocx && !isDoc && !isImage) {
        return res.status(400).json({
          success: false,
          error: `Tipe file "${ext || mimeFromUri || "tidak dikenal"}" tidak didukung. Unggah file Word (.docx, .doc), PDF (.pdf), atau Gambar soal (.png, .jpg, .webp).`,
        });
      }

      // 1. Word (.docx / .doc -> LibreOffice -> .docx) exact-order OOXML + OMML + Table + Image extractor
      if (isDocx || isDoc) {
        if (ext === ".docx" && !isZipBuffer(fileBuffer)) {
          return res.status(400).json({
            success: false,
            error: "File .docx rusak atau bukan dokumen Word OOXML yang valid.",
          });
        }
        if (ext === ".doc" && !isZipBuffer(fileBuffer) && !isLegacyDocBuffer(fileBuffer)) {
          return res.status(400).json({
            success: false,
            error: "File .doc rusak atau formatnya tidak valid. Pastikan file benar-benar dokumen Word (.doc/.docx).",
          });
        }

        const wordRes = await parseWordDocumentBuffer({
          buffer: fileBuffer,
          fileName: fileName || (isDoc ? "soal.doc" : "soal.docx"),
          subject,
          grade,
        });

        return res.json({
          success: true,
          sourceFormat: wordRes.sourceFormat,
          extractedImagesCount: wordRes.extractedImagesCount,
          questions: wordRes.questions,
        });
      }

      // 2. PDF or Image Scan (foto/screenshot) via pre-rendered canvas pages + Gemini Vision + sharp crop
      if (!isImage && !isPdfBuffer(fileBuffer)) {
        return res.status(400).json({
          success: false,
          error: "File PDF kosong, rusak, atau tidak memiliki header %PDF- yang valid.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "GEMINI_API_KEY belum dikonfigurasi pada Secrets server sehingga OCR/pembacaan file soal tidak dapat dijalankan.",
        });
      }

      const preRenderedPageImages = !isBinaryUpload && Array.isArray(body.pageImages)
        ? body.pageImages.filter((item: unknown): item is string => typeof item === "string" && item.trim().length > 0)
        : [];
      const clientExtractedText = !isBinaryUpload && typeof body.extractedText === "string"
        ? body.extractedText
        : "";

      const ai = getGeminiClient();
      const pdfRes = await parsePdfQuestionsMultimodal({
        ai,
        pdfBuffer: fileBuffer,
        pdfBase64Clean: cleanBase64,
        fileName: fileName || (isImage ? "soal-gambar.png" : "soal-ujian.pdf"),
        subject,
        grade,
        preRenderedPageImages,
        clientExtractedText,
        isImageFile: isImage,
        generateContentWithModelFallback: ({ ai: client, contents, config }) =>
          generateContentWithModelFallback({ ai: client, contents, config }),
        safeParseJson,
      });

      return res.json({
        success: true,
        sourceFormat: pdfRes.sourceFormat,
        pageCount: pdfRes.pageCount,
        modelUsed: pdfRes.modelUsed,
        croppedRegionsCount: pdfRes.croppedRegionsCount,
        extractedImagesCount: pdfRes.croppedRegionsCount,
        questions: pdfRes.questions,
      });
    } catch (error: any) {
      console.error("Parse uploaded questions error:", error);
      const rawMsg = String(error?.message || "");
      const statusCode = /kosong|rusak|valid|didukung|wajib|tidak ada butir soal/i.test(rawMsg) ? 422 : 500;
      res.status(statusCode).json({
        success: false,
        error: statusCode === 422 ? rawMsg : formatGeminiErrorMessage(error),
      });
    }
  };

  app.post("/api/gemini/parse-questions", handleParseUploadedQuestions);
  // Keep legacy route compatible for existing callers
  app.post("/api/gemini/parse-pdf-questions", handleParseUploadedQuestions);

  // API endpoint for generating an educational Matplotlib chart (via Python Code Execution) or SVG illustration matching a question
  app.post("/api/gemini/generate-question-image", async (req, res) => {
    try {
      const { questionText, options, correctAnswer, explanation, subject, topic, hint, cachedContentName, useMatplotlib } = req.body || {};

      if (!questionText || typeof questionText !== "string" || !questionText.trim()) {
        return res.status(400).json({
          success: false,
          error: "Teks soal wajib diisi sebelum membuat grafik/gambar otomatis.",
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "GEMINI_API_KEY belum dikonfigurasi pada Secrets server sehingga pembuatan grafik tidak dapat dijalankan.",
        });
      }

      const ai = getGeminiClient();
      const result = await generateQuestionGraphicWithMatplotlib(ai, {
        questionText,
        options: Array.isArray(options) ? options : undefined,
        correctAnswer: correctAnswer ? String(correctAnswer) : undefined,
        explanation: explanation ? String(explanation) : undefined,
        subject,
        topic,
        hint,
        cachedContentName,
        useMatplotlib: useMatplotlib !== false,
      });

      res.json({
        success: true,
        imageUrl: result.imageUrl,
        caption: result.caption,
        method: result.method,
        pythonCode: result.pythonCode,
        executionOutput: result.executionOutput,
      });
    } catch (error: any) {
      console.error("Gemini question image generation error:", error);
      res.status(500).json({
        success: false,
        error: formatGeminiErrorMessage(error),
      });
    }
  });

  // API endpoint for parsing teacher and student roster files (PDF, Word doc, Excel, CSV, text) using Gemini multimodal
  app.post("/api/gemini/parse-users-file", async (req, res) => {
    try {
      const { fileBase64, fileName, mimeType, role, targetClassName } = req.body || {};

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
      const cleanedTargetClass = role !== 'teacher' && typeof targetClassName === 'string' ? targetClassName.trim() : '';

      const prompt = role === 'teacher'
        ? `Ekstrak daftar akun Guru dari dokumen "${fileName || "data-guru"}" secara teliti.
Untuk setiap guru, ekstrak:
- name (string, nama lengkap guru beserta gelar jika ada)
- nip (string, NIP / Nomor Induk Pegawai guru)
- subject (string, mata pelajaran yang diampu guru, misal "Matematika", "Fisika", "Bahasa Indonesia". Jika ada beberapa tulis dipisah koma. Jika tidak tertulis, isi "Mata Pelajaran Umum")
- phone (string, opsional)
- password (string, default "guru123" jika tidak tertulis).

Jangan membuat atau mengisi email. Keluarkan hasil sebagai JSON array objek.`
        : `Ekstrak daftar akun Siswa dari dokumen "${fileName || "data-siswa"}" secara teliti.
Untuk setiap siswa, ekstrak:
- name (string, nama lengkap siswa)
- nisn (string, NISN atau NIS siswa)
- className (string, ${cleanedTargetClass ? `WAJIB isi "${cleanedTargetClass}" untuk semua siswa` : 'misal "XII MIPA 1"'})
- phone (string, opsional)
- password (string, default "siswa123" jika tidak tertulis).

Jangan membuat atau mengisi email. Keluarkan hasil sebagai JSON array objek.`;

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
      const { response } = await generateContentWithModelFallback({
        ai,
        contents: geminiContents,
        config: {
          systemInstruction:
            role === 'teacher'
              ? "Anda adalah sistem ekstraksi data guru sekolah Indonesia. Ekstrak nama lengkap, NIP, dan mata pelajaran yang diampu ke dalam JSON array tanpa email."
              : "Anda adalah sistem ekstraksi data siswa sekolah Indonesia. Ekstrak nama lengkap, NISN/NIS, dan kelas ke dalam JSON array tanpa email.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                nip: { type: Type.STRING },
                nisn: { type: Type.STRING },
                subject: { type: Type.STRING },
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
      const parsed = safeParseJson(rawText, []);

      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(422).json({
          success: false,
          error: "Tidak ada data pengguna yang berhasil diekstrak dari file tersebut.",
        });
      }

      const normalizedUsers = parsed.map((item: any, idx: number) => ({
        id: `usr-imp-${Date.now()}-${idx + 1}`,
        name: String(item.name || "").trim(),
        email: "",
        role: role || "student",
        nip: role === 'teacher' ? (String(item.nip || "").trim() || `NIP-${Date.now()}-${idx}`) : undefined,
        nisn: role === 'student' ? (String(item.nisn || "").trim() || `NISN-${Date.now()}-${idx}`) : undefined,
        subject: role === 'teacher' ? (String(item.subject || "").trim() || "Mata Pelajaran Umum") : undefined,
        className:
          role === 'student'
            ? (cleanedTargetClass || String(item.className || "XII MIPA 1").trim())
            : undefined,
        phone: item.phone ? String(item.phone) : undefined,
        password: item.password ? String(item.password) : role === 'teacher' ? 'guru123' : 'siswa123',
        status: "active",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
      }));

      res.json({ success: true, users: normalizedUsers });
    } catch (err: any) {
      console.error("Parse users file error:", err);
      res.status(500).json({ success: false, error: formatGeminiErrorMessage(err) });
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

  // ===================== SECURE STUDENT EXAM DELIVERY, AUTOSAVE & SERVER GRADING =====================
  const stripExamAnswerKeys = (exam: any) => {
    if (!exam || typeof exam !== "object") return exam;
    return {
      ...exam,
      questions: Array.isArray(exam.questions)
        ? exam.questions.map((q: any) => {
            const { correctAnswer: _ca, explanation: _ex, rubricCriteria: _rc, ...safeQ } = q || {};
            return safeQ;
          })
        : [],
    };
  };

  const normalizeAnswerForCompare = (val: any): string =>
    String(val ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();

  const gradeExamOnServer = (exam: any, studentAnswers: Record<string, string>) => {
    const questions = Array.isArray(exam?.questions) ? exam.questions : [];
    let totalEarned = 0;
    let totalMax = 0;

    for (const q of questions) {
      const weight = Number.isFinite(Number(q?.points)) ? Math.max(0, Number(q.points)) : 10;
      totalMax += weight;
      const ans = normalizeAnswerForCompare(studentAnswers?.[q.id]);
      const key = normalizeAnswerForCompare(q?.correctAnswer);
      if (!ans || !key) continue;

      let isMatch = ans === key;
      if (!isMatch && Array.isArray(q?.options) && q.options.length > 0) {
        const normalizedOpts = q.options.map((o: any) => normalizeAnswerForCompare(o));
        // Support single-letter key (a..e) matching option text, or vice versa
        if (/^[a-e]$/.test(key)) {
          const idx = key.charCodeAt(0) - 97;
          if (normalizedOpts[idx] && ans === normalizedOpts[idx]) {
            isMatch = true;
          }
        }
        if (!isMatch && /^[a-e]$/.test(ans)) {
          const idx = ans.charCodeAt(0) - 97;
          if (normalizedOpts[idx] && key === normalizedOpts[idx]) {
            isMatch = true;
          }
        }
      }

      if (isMatch) {
        totalEarned += weight;
      }
    }

    const score = Math.round(Math.min(100, totalEarned) * 100) / 100;
    const maxScore = Math.round((totalMax > 0 ? totalMax : 100) * 100) / 100;
    return { score, maxScore };
  };

  app.get("/api/student/exams", async (req, res) => {
    try {
      const schoolId = String(req.query.schoolId || "").trim();
      const state = await readPersistedDiskState();
      const allExams = Array.isArray(state?.exams) ? state.exams : [];
      const activeSanitized = allExams
        .filter(
          (ex: any) =>
            ex &&
            ex.approvedByAdmin &&
            ex.status === "active" &&
            (!schoolId || !ex.schoolId || ex.schoolId === schoolId)
        )
        .map(stripExamAnswerKeys);

      res.json({ success: true, exams: activeSanitized });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Gagal memuat daftar ujian siswa." });
    }
  });

  app.post("/api/student/exams/:examId/start", async (req, res) => {
    try {
      const examId = String(req.params.examId || "").trim();
      const { studentId, studentName, studentClass, token } = req.body || {};
      if (!examId || !studentId) {
        return res.status(400).json({ success: false, error: "Identitas ujian dan siswa wajib disertakan." });
      }

      const state = (await readPersistedDiskState()) || {};
      const examsList = Array.isArray(state.exams) ? state.exams : [];
      const targetExam = examsList.find((e: any) => e && e.id === examId);
      if (!targetExam) {
        return res.status(404).json({ success: false, error: "Ujian tidak ditemukan di server." });
      }

      if (targetExam.token && String(token || "").trim().toUpperCase() !== String(targetExam.token).trim().toUpperCase()) {
        return res.status(403).json({ success: false, error: "Token ujian tidak valid." });
      }

      const attemptId = `att-prog-${examId}-${studentId}`;
      const existingAttempts = Array.isArray(state.attempts) ? state.attempts : [];
      const existingAttempt = existingAttempts.find((a: any) => a && a.id === attemptId);

      let activeAttempt = existingAttempt;
      if (!activeAttempt) {
        activeAttempt = {
          id: attemptId,
          examId: targetExam.id,
          examTitle: targetExam.title,
          studentId: String(studentId),
          studentName: String(studentName || "Siswa"),
          studentClass: String(studentClass || "-"),
          startTime: new Date().toISOString(),
          answers: {},
          flagged: {},
          currentQuestionIndex: 0,
          timeLeftSeconds: Math.max(1, Number(targetExam.durationMinutes) || 60) * 60,
          maxScore: Math.round(
            (Array.isArray(targetExam.questions)
              ? targetExam.questions.reduce((s: number, q: any) => s + (Number(q?.points) || 0), 0)
              : 100) * 100
          ) / 100 || 100,
          violations: [],
          status: "in_progress",
          lastSavedAt: new Date().toISOString(),
        };
        await writePersistedDiskState({ attempts: [activeAttempt] });
      }

      res.json({
        success: true,
        exam: stripExamAnswerKeys(targetExam),
        attempt: activeAttempt,
      });
    } catch (err: any) {
      console.error("Start student exam error:", err);
      res.status(500).json({ success: false, error: err.message || "Gagal memulai sesi ujian." });
    }
  });

  app.post("/api/student/exams/:examId/autosave", async (req, res) => {
    try {
      const examId = String(req.params.examId || "").trim();
      const { studentId, studentName, studentClass, answers, flagged, currentQuestionIndex, timeLeftSeconds, violations } =
        req.body || {};

      if (!examId || !studentId) {
        return res.status(400).json({ success: false, error: "examId dan studentId wajib diisi." });
      }

      const state = (await readPersistedDiskState()) || {};
      const targetExam = (Array.isArray(state.exams) ? state.exams : []).find((e: any) => e && e.id === examId);
      const attemptId = `att-prog-${examId}-${studentId}`;
      const existingAttempt = (Array.isArray(state.attempts) ? state.attempts : []).find((a: any) => a && a.id === attemptId);

      // Do not overwrite already submitted attempts
      if (existingAttempt && existingAttempt.status !== "in_progress") {
        return res.json({ success: true, alreadySubmitted: true, attempt: existingAttempt });
      }

      const nowIso = new Date().toISOString();
      const updatedAttempt = {
        ...(existingAttempt || {}),
        id: attemptId,
        examId,
        examTitle: targetExam?.title || existingAttempt?.examTitle || "Ujian Sekolah",
        studentId: String(studentId),
        studentName: String(studentName || existingAttempt?.studentName || "Siswa"),
        studentClass: String(studentClass || existingAttempt?.studentClass || "-"),
        startTime: existingAttempt?.startTime || nowIso,
        answers: answers && typeof answers === "object" ? answers : existingAttempt?.answers || {},
        flagged: flagged && typeof flagged === "object" ? flagged : existingAttempt?.flagged || {},
        currentQuestionIndex: Number.isFinite(Number(currentQuestionIndex)) ? Number(currentQuestionIndex) : 0,
        timeLeftSeconds: Number.isFinite(Number(timeLeftSeconds)) ? Math.max(0, Number(timeLeftSeconds)) : undefined,
        violations: Array.isArray(violations) ? violations : existingAttempt?.violations || [],
        maxScore: existingAttempt?.maxScore || 100,
        status: "in_progress",
        lastSavedAt: nowIso,
      };

      await writePersistedDiskState({ attempts: [updatedAttempt] });
      res.json({ success: true, lastSavedAt: nowIso });
    } catch (err: any) {
      console.error("Autosave exam error:", err);
      res.status(500).json({ success: false, error: err.message || "Gagal autosave jawaban." });
    }
  });

  app.post("/api/student/exams/:examId/submit", async (req, res) => {
    try {
      const examId = String(req.params.examId || "").trim();
      const { studentId, studentName, studentClass, answers, violations, status } = req.body || {};
      if (!examId || !studentId) {
        return res.status(400).json({ success: false, error: "examId dan studentId wajib diisi." });
      }

      const state = (await readPersistedDiskState()) || {};
      const targetExam = (Array.isArray(state.exams) ? state.exams : []).find((e: any) => e && e.id === examId);
      if (!targetExam) {
        return res.status(404).json({ success: false, error: "Ujian tidak ditemukan di server untuk penilaian." });
      }

      const finalAnswers = answers && typeof answers === "object" ? answers : {};
      const { score, maxScore } = gradeExamOnServer(targetExam, finalAnswers);

      const attemptId = `att-prog-${examId}-${studentId}`;
      const existingAttempt = (Array.isArray(state.attempts) ? state.attempts : []).find((a: any) => a && a.id === attemptId);
      const validFinalStatus = ["submitted", "auto_submitted", "disqualified"].includes(status)
        ? status
        : "submitted";

      const gradedAttempt = {
        id: attemptId,
        examId: targetExam.id,
        examTitle: targetExam.title,
        studentId: String(studentId),
        studentName: String(studentName || existingAttempt?.studentName || "Siswa"),
        studentClass: String(studentClass || existingAttempt?.studentClass || "-"),
        startTime: existingAttempt?.startTime || new Date().toISOString(),
        endTime: new Date().toISOString(),
        answers: finalAnswers,
        score,
        maxScore,
        violations: Array.isArray(violations) ? violations : existingAttempt?.violations || [],
        status: validFinalStatus,
        lastSavedAt: new Date().toISOString(),
      };

      await writePersistedDiskState({ attempts: [gradedAttempt] });
      res.json({ success: true, attempt: gradedAttempt });
    } catch (err: any) {
      console.error("Submit & grade exam error:", err);
      res.status(500).json({ success: false, error: err.message || "Gagal menilai dan mengumpulkan ujian di server." });
    }
  });

  // Persistent teacher draft storage (survives page reload even with large extracted images)
  app.get("/api/teacher/drafts/:userId", async (req, res) => {
    try {
      const userId = String(req.params.userId || "").trim();
      const saved = await readPersistedDiskState();
      const draft = (userId && saved?.teacherDrafts?.[userId]) || null;
      res.json({ success: true, draft });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Gagal memuat draf guru." });
    }
  });

  app.post("/api/teacher/drafts/:userId", async (req, res) => {
    try {
      const userId = String(req.params.userId || "").trim();
      if (!userId) {
        return res.status(400).json({ success: false, error: "userId wajib diisi." });
      }
      const payload = req.body && typeof req.body === "object" ? req.body : {};
      const saved = await writePersistedDiskState({
        teacherDrafts: {
          [userId]: {
            ...payload,
            updatedAt: payload.updatedAt || new Date().toISOString(),
          },
        },
      });
      res.json({ success: true, updatedAt: saved.updatedAt });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Gagal menyimpan draf guru." });
    }
  });

  // Persistent app state endpoints (supports full authoritative sync + non-destructive merge on disk)
  app.get("/api/state", async (req, res) => {
    try {
      const saved = await readPersistedDiskState();
      if (!saved) {
        return res.json({ success: true, exists: false, state: null });
      }
      const role = String(req.query.role || "").trim().toLowerCase();
      if (role === "student") {
        return res.json({
          success: true,
          exists: true,
          state: {
            ...saved,
            exams: Array.isArray(saved.exams) ? saved.exams.map(stripExamAnswerKeys) : [],
            questions: Array.isArray(saved.questions)
              ? saved.questions.map((q: any) => {
                  const { correctAnswer: _ca, explanation: _ex, rubricCriteria: _rc, ...safeQ } = q || {};
                  return safeQ;
                })
              : [],
          },
        });
      }
      res.json({ success: true, exists: true, state: saved });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message || "Gagal memuat state tersimpan." });
    }
  });

  app.post("/api/state", async (req, res) => {
    try {
      const payload = req.body || {};
      const saved = await writePersistedDiskState(payload);
      res.json({ success: true, updatedAt: saved.updatedAt });
    } catch (err: any) {
      console.error("Save app state error:", err);
      res.status(500).json({ success: false, error: err.message || "Gagal menyimpan state aplikasi." });
    }
  });

  // Ensure unknown /api/* routes ALWAYS return JSON (never HTML SPA fallback)
  app.all("/api/*", (_req, res) => {
    res.status(404).json({
      success: false,
      error: "Endpoint API tidak ditemukan pada server.",
    });
  });

  // Ensure Express middleware errors (e.g., PayloadTooLargeError, malformed JSON) return JSON, never HTML
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) return next();
    if (res.headersSent) return next(err);

    if (err.type === "entity.too.large" || err.status === 413) {
      return res.status(413).json({
        success: false,
        error: "Ukuran file atau payload terlalu besar (batas maksimal 60 MB).",
      });
    }
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({
        success: false,
        error: "Format body JSON permintaan tidak valid.",
      });
    }

    if (req.path.startsWith("/api")) {
      return res.status(err.status || 500).json({
        success: false,
        error: err.message || "Terjadi kesalahan internal server.",
      });
    }
    return next(err);
  });

  // Serve built static assets in production if dist/ exists, otherwise mount Vite middleware
  const distPath = path.join(__dirname, "dist");
  const distIndexPath = path.join(distPath, "index.html");
  const useStaticProd = process.env.NODE_ENV === "production" && fs.existsSync(distIndexPath);

  if (useStaticProd) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use(vite.middlewares);
  }

  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const httpServer = app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}`);
  });
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 66000;
  httpServer.requestTimeout = 180000;
}

startServer();
