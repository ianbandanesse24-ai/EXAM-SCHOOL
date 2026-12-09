import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import sharp from "sharp";
import { ommlNodeToLatex } from "./ommlToLatex";
import { formatAllMathToUnicode } from "./mathToUnicode";

const execFileAsync = promisify(execFile);

export interface ExtractedQuestionDraft {
  id: string;
  number: number;
  type: "multiple_choice" | "essay" | "true_false" | "fill_blank" | "matching";
  question: string;
  richHtml?: string;
  options?: string[];
  optionImages?: (string | null)[];
  optionRichHtml?: (string | null)[];
  correctAnswer: string;
  explanation: string;
  points: number;
  subject: string;
  topic: string;
  grade: string;
  cognitiveLevel: string;
  difficulty: "Mudah" | "Sedang" | "Sulit";
  approvedByTeacher: false;
  imageUrl?: string;
  imageCaption?: string;
  needsReview: boolean;
  reviewReasons: string[];
  croppedAreaImageUrl?: string;
  sourceOrder: number;
  sourceFormat: "docx" | "doc" | "pdf_text" | "pdf_scan";
}

type OrderedNode = Record<string, any>;

const MAX_DOC_BYTES = 25 * 1024 * 1024;

function getTagName(node: OrderedNode): string | null {
  for (const k of Object.keys(node)) {
    if (k !== ":@" && k !== "#text") return k;
  }
  return null;
}

function getChildren(node: OrderedNode, tag: string): OrderedNode[] {
  const v = node[tag];
  return Array.isArray(v) ? v : [];
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hasArabicChars(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function sanitizeInlineSvg(rawSvg: string): string {
  let svg = (rawSvg || "").trim();
  const match = svg.match(/<svg[\s\S]*<\/svg>/i);
  if (match) svg = match[0];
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
}

async function convertLegacyVectorToPngDataUrl(buf: Buffer, ext: string, tmpDir: string, name: string): Promise<string | null> {
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, "_");
  const inFile = path.join(tmpDir, `${safeName}${ext}`);
  const outPng = path.join(tmpDir, `${safeName}.png`);
  try {
    await fs.promises.writeFile(inFile, buf);
    await execFileAsync(
      "soffice",
      ["--headless", "--norestore", "--convert-to", "png", "--outdir", tmpDir, inFile],
      { timeout: 20000 }
    );
    if (!fs.existsSync(outPng)) return null;
    const pngBuf = await fs.promises.readFile(outPng);
    const trimmed = await sharp(pngBuf)
      .flatten({ background: "#ffffff" })
      .trim({ threshold: 10 })
      .png({ compressionLevel: 8 })
      .toBuffer()
      .catch(() => pngBuf);
    return `data:image/png;base64,${trimmed.toString("base64")}`;
  } catch {
    return null;
  }
}

async function normalizeMediaFile(buf: Buffer, filePathInZip: string, tmpDir: string, idx: number): Promise<string | null> {
  const ext = path.extname(filePathInZip).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(ext)) {
    try {
      const meta = await sharp(buf).metadata();
      if (buf.length > 1200 * 1024 || (meta.width && meta.width > 1400)) {
        const resized = await sharp(buf)
          .resize({ width: 1200, withoutEnlargement: true })
          .png({ compressionLevel: 8 })
          .toBuffer();
        return `data:image/png;base64,${resized.toString("base64")}`;
      }
    } catch {
      // Fallback to raw base64
    }
    const mime =
      ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".gif"
        ? "image/gif"
        : ext === ".webp"
        ? "image/webp"
        : "image/png";
    return `data:${mime};base64,${buf.toString("base64")}`;
  }

  if (ext === ".svg") {
    return sanitizeInlineSvg(buf.toString("utf8"));
  }

  if (ext === ".wmf" || ext === ".emf") {
    return await convertLegacyVectorToPngDataUrl(buf, ext, tmpDir, `ole_${idx}`);
  }

  // Try sharp fallback for bmp/tiff
  try {
    const converted = await sharp(buf).png().toBuffer();
    return `data:image/png;base64,${converted.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function convertDocToDocxBuffer(docBuffer: Buffer, originalName: string): Promise<Buffer> {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "examguard-doc-"));
  try {
    const ext = path.extname(originalName || ".doc").toLowerCase() || ".doc";
    const inputPath = path.join(tmpDir, `input${ext}`);
    const outDocxPath = path.join(tmpDir, "input.docx");
    await fs.promises.writeFile(inputPath, docBuffer);

    await execFileAsync(
      "soffice",
      ["--headless", "--norestore", "--convert-to", "docx", "--outdir", tmpDir, inputPath],
      { timeout: 35000 }
    );

    if (!fs.existsSync(outDocxPath)) {
      throw new Error("LibreOffice gagal mengonversi file .doc ke .docx.");
    }
    const resultBuf = await fs.promises.readFile(outDocxPath);
    if (!resultBuf || resultBuf.length < 100) {
      throw new Error("Hasil konversi .doc ke .docx kosong atau rusak.");
    }
    return resultBuf;
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export function isZipBuffer(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

export function isLegacyDocBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 8) return false;
  // OLE2 CFBF magic D0 CF 11 E0 A1 B1 1A E1
  const isOle2 = buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  if (isOle2) return true;
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").trimStart();
  if (head.startsWith("{\\rtf")) return true;
  if (/^<(?:html|\?xml|!doctype\s+html)/i.test(head) || /^MIME-Version:/i.test(head)) return true;
  return false;
}

interface ParsedRunResult {
  plain: string;
  html: string;
  images: string[];
}

function collectEmbeddedRelIds(node: OrderedNode): string[] {
  const rIds: string[] = [];
  const walk = (n: OrderedNode) => {
    const attrs = n[":@"] || {};
    for (const attrName of ["@_r:embed", "@_r:id", "@_r:link"]) {
      if (attrs[attrName]) {
        rIds.push(String(attrs[attrName]));
      }
    }
    const tag = getTagName(n);
    if (!tag) return;
    for (const child of getChildren(n, tag)) {
      walk(child);
    }
  };
  walk(node);
  return rIds;
}

const SYMBOL_FONT_ASCII_MAP: Record<string, string> = {
  a: "α",
  b: "β",
  c: "χ",
  d: "δ",
  e: "ε",
  f: "φ",
  g: "γ",
  h: "η",
  i: "ι",
  j: "ϕ",
  k: "κ",
  l: "λ",
  m: "μ",
  n: "ν",
  o: "ο",
  p: "π",
  q: "θ",
  r: "ρ",
  s: "σ",
  t: "τ",
  u: "υ",
  v: "ϖ",
  w: "ω",
  x: "ξ",
  y: "ψ",
  z: "ζ",
  A: "Α",
  B: "Β",
  C: "Χ",
  D: "Δ",
  E: "Ε",
  F: "Φ",
  G: "Γ",
  H: "Η",
  I: "Ι",
  J: "ϑ",
  K: "Κ",
  L: "Λ",
  M: "Μ",
  N: "Ν",
  O: "Ο",
  P: "Π",
  Q: "Θ",
  R: "Ρ",
  S: "Σ",
  T: "Τ",
  U: "Υ",
  V: "ς",
  W: "Ω",
  X: "Ξ",
  Y: "Ψ",
  Z: "Ζ",
};

const SYMBOL_FONT_CODE_MAP: Record<number, string> = {
  0xa3: "≤",
  0xa4: "/",
  0xa5: "∞",
  0xa6: "ƒ",
  0xa7: "•",
  0xab: "↔",
  0xac: "←",
  0xad: "↑",
  0xae: "→",
  0xaf: "↓",
  0xb0: "°",
  0xb1: "±",
  0xb2: "″",
  0xb3: "≥",
  0xb4: "×",
  0xb5: "∝",
  0xb6: "∂",
  0xb7: "•",
  0xb8: "÷",
  0xb9: "≠",
  0xba: "≡",
  0xbb: "≈",
  0xbc: "…",
  0xc0: "ℵ",
  0xc4: "⊗",
  0xc5: "⊕",
  0xc6: "∅",
  0xc7: "∩",
  0xc8: "∪",
  0xc9: "⊃",
  0xca: "⊇",
  0xcb: "⊄",
  0xcc: "⊂",
  0xcd: "⊆",
  0xce: "∈",
  0xcf: "∉",
  0xd0: "∠",
  0xd1: "∇",
  0xd5: "∏",
  0xd6: "√",
  0xd7: "⋅",
  0xd8: "¬",
  0xd9: "∧",
  0xda: "∨",
  0xdb: "⇔",
  0xdc: "⇐",
  0xde: "⇒",
  0xe5: "∑",
  0xf2: "∫",
};

function decodeSymbolCodePoint(code: number, fontName: string): string {
  const lowByte = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code;
  if (SYMBOL_FONT_CODE_MAP[lowByte]) {
    return SYMBOL_FONT_CODE_MAP[lowByte];
  }
  const ch = String.fromCodePoint(lowByte);
  if (/symbol/i.test(fontName) && SYMBOL_FONT_ASCII_MAP[ch]) {
    return SYMBOL_FONT_ASCII_MAP[ch];
  }
  if (code >= 0xf000 && code <= 0xf0ff) {
    return lowByte >= 0x20 && lowByte <= 0x7e ? ch : "•";
  }
  return String.fromCodePoint(code);
}

function mapSymbolFontString(txt: string): string {
  return [...txt]
    .map((ch) => {
      const code = ch.codePointAt(0) || 0;
      if (code >= 0xf000 && code <= 0xf0ff) {
        return decodeSymbolCodePoint(code, "Symbol");
      }
      return SYMBOL_FONT_ASCII_MAP[ch] || SYMBOL_FONT_CODE_MAP[code] || ch;
    })
    .join("");
}

interface ParsedRunResult {
  plain: string;
  html: string;
  images: string[];
  vertAlign: "superscript" | "subscript" | "";
}

function parseRunNode(runNode: OrderedNode, mediaByRelId: Map<string, string>): ParsedRunResult {
  const children = getChildren(runNode, "w:r");
  let vertAlign: "superscript" | "subscript" | "" = "";
  let isRtl = false;
  let isBold = false;
  let isItalic = false;
  let isSymbolFont = false;

  const rPr = children.find((c) => Object.prototype.hasOwnProperty.call(c, "w:rPr"));
  if (rPr) {
    for (const prop of getChildren(rPr, "w:rPr")) {
      const pTag = getTagName(prop);
      if (pTag === "w:vertAlign") {
        const va = String(prop[":@"]?.["@_w:val"] || "").toLowerCase();
        if (va === "superscript" || va === "subscript") vertAlign = va;
      } else if (pTag === "w:rFonts") {
        const attrs = prop[":@"] || {};
        const fonts = [attrs["@_w:ascii"], attrs["@_w:hAnsi"], attrs["@_w:cs"]].join(" ");
        if (/\bSymbol\b/i.test(fonts)) {
          isSymbolFont = true;
        }
      } else if (pTag === "w:rtl") {
        const v = prop[":@"]?.["@_w:val"];
        if (v !== "0" && v !== "false") isRtl = true;
      } else if (pTag === "w:b") {
        const v = prop[":@"]?.["@_w:val"];
        if (v !== "0" && v !== "false") isBold = true;
      } else if (pTag === "w:i") {
        const v = prop[":@"]?.["@_w:val"];
        if (v !== "0" && v !== "false") isItalic = true;
      }
    }
  }

  let plain = "";
  let html = "";
  const images: string[] = [];

  for (const child of children) {
    const tag = getTagName(child);
    if (!tag) continue;

    if (tag === "w:t" || tag === "w:delText") {
      const rawTxt = getChildren(child, tag)
        .map((c) => (typeof c["#text"] === "string" || typeof c["#text"] === "number" ? String(c["#text"]) : ""))
        .join("");
      const txt = isSymbolFont ? mapSymbolFontString(rawTxt) : rawTxt;
      plain += txt;
      let escaped = escapeHtml(txt);
      if (vertAlign === "superscript") {
        escaped = `<sup>${escaped}</sup>`;
      } else if (vertAlign === "subscript") {
        escaped = `<sub>${escaped}</sub>`;
      }
      if (isBold && txt.trim()) escaped = `<strong>${escaped}</strong>`;
      if (isItalic && txt.trim()) escaped = `<em>${escaped}</em>`;
      if ((isRtl || hasArabicChars(txt)) && txt.trim()) {
        escaped = hasArabicChars(txt) ? `<span dir="rtl" class="rtl-arabic">${escaped}</span>` : escaped;
      }
      html += escaped;
    } else if (tag === "w:tab") {
      plain += " ";
      html += " ";
    } else if (tag === "w:br" || tag === "w:cr") {
      plain += "\n";
      html += "<br/>";
    } else if (tag === "w:sym") {
      const charHex = String(child[":@"]?.["@_w:char"] || "");
      const symFont = String(child[":@"]?.["@_w:font"] || "");
      const code = parseInt(charHex, 16);
      if (!Number.isNaN(code)) {
        const symChar = decodeSymbolCodePoint(code, symFont);
        plain += symChar;
        html += escapeHtml(symChar);
      }
    } else if (tag === "w:drawing" || tag === "w:pict" || tag === "w:object") {
      const relIds = Array.from(new Set(collectEmbeddedRelIds(child)));
      for (const rId of relIds) {
        const dataUrl = mediaByRelId.get(rId);
        if (dataUrl) {
          images.push(dataUrl);
          html += `<img src="${dataUrl}" alt="Gambar Soal" class="exam-inline-img" />`;
        }
      }
    } else if (tag === "mc:AlternateContent") {
      const altChildren = getChildren(child, "mc:AlternateContent");
      const choiceNode = altChildren.find((c) => getTagName(c) === "mc:Choice");
      const fallbackNode = altChildren.find((c) => getTagName(c) === "mc:Fallback");
      const chosen = choiceNode || fallbackNode;
      if (chosen) {
        const relIds = Array.from(new Set(collectEmbeddedRelIds(chosen)));
        for (const rId of relIds) {
          const dataUrl = mediaByRelId.get(rId);
          if (dataUrl) {
            images.push(dataUrl);
            html += `<img src="${dataUrl}" alt="Gambar Soal" class="exam-inline-img" />`;
          }
        }
      }
    }
  }

  return { plain, html, images, vertAlign };
}

interface NumberingTracker {
  formats: Map<string, string>; // `${numId}:${ilvl}` -> numFmt
  counters: Map<string, number>;
}

function buildNumberingTracker(numberingXml: string | null, xmlParser: XMLParser): NumberingTracker {
  const tracker: NumberingTracker = { formats: new Map(), counters: new Map() };
  if (!numberingXml) return tracker;

  try {
    const parsed = xmlParser.parse(numberingXml) as OrderedNode[];
    const root = parsed.find((n) => Object.prototype.hasOwnProperty.call(n, "w:numbering"));
    if (!root) return tracker;
    const rootChildren = getChildren(root, "w:numbering");

    const abstractFormats = new Map<string, Map<string, string>>();
    const numToAbstract = new Map<string, string>();

    for (const child of rootChildren) {
      const tag = getTagName(child);
      if (tag === "w:abstractNum") {
        const absId = String(child[":@"]?.["@_w:abstractNumId"] || "");
        const lvlMap = new Map<string, string>();
        for (const sub of getChildren(child, "w:abstractNum")) {
          if (getTagName(sub) === "w:lvl") {
            const ilvl = String(sub[":@"]?.["@_w:ilvl"] || "0");
            const numFmtNode = getChildren(sub, "w:lvl").find((n) => getTagName(n) === "w:numFmt");
            const numFmt = String(numFmtNode?.[":@"]?.["@_w:val"] || "decimal");
            lvlMap.set(ilvl, numFmt);
          }
        }
        abstractFormats.set(absId, lvlMap);
      } else if (tag === "w:num") {
        const numId = String(child[":@"]?.["@_w:numId"] || "");
        const absRef = getChildren(child, "w:num").find((n) => getTagName(n) === "w:abstractNumId");
        const absId = String(absRef?.[":@"]?.["@_w:val"] || "");
        if (numId && absId) numToAbstract.set(numId, absId);
      }
    }

    for (const [numId, absId] of numToAbstract.entries()) {
      const lvlMap = abstractFormats.get(absId);
      if (!lvlMap) continue;
      for (const [ilvl, fmt] of lvlMap.entries()) {
        tracker.formats.set(`${numId}:${ilvl}`, fmt);
      }
    }
  } catch {
    // ignore malformed numbering.xml
  }

  return tracker;
}

function nextAutoListPrefix(tracker: NumberingTracker, numId: string, ilvl: string): string {
  const key = `${numId}:${ilvl}`;
  const fmt = tracker.formats.get(key) || (ilvl === "0" ? "decimal" : "upperLetter");
  const nextCount = (tracker.counters.get(key) || 0) + 1;
  tracker.counters.set(key, nextCount);

  if (fmt === "bullet") return "";
  if (fmt === "upperLetter" || fmt === "lowerLetter") {
    const letter = String.fromCharCode(65 + ((nextCount - 1) % 26));
    return `${letter}. `;
  }
  if (fmt === "decimal") {
    return `${nextCount}. `;
  }
  return "";
}

interface ParsedParagraphBlock {
  kind: "paragraph";
  plain: string;
  html: string;
  images: string[];
  isRtlParagraph: boolean;
}

interface ParsedTableBlock {
  kind: "table";
  html: string;
  plain: string;
  rows: Array<Array<{ plain: string; html: string; images: string[]; colspan: number; rowspan: number }>>;
  images: string[];
}

type DocBlock = ParsedParagraphBlock | ParsedTableBlock;

function parseParagraphNode(
  pNode: OrderedNode,
  mediaByRelId: Map<string, string>,
  numberingTracker: NumberingTracker
): ParsedParagraphBlock {
  const children = getChildren(pNode, "w:p");
  let isRtlParagraph = false;
  let numId = "";
  let ilvl = "0";

  const pPr = children.find((c) => Object.prototype.hasOwnProperty.call(c, "w:pPr"));
  if (pPr) {
    for (const prop of getChildren(pPr, "w:pPr")) {
      const tag = getTagName(prop);
      if (tag === "w:bidi") {
        const v = prop[":@"]?.["@_w:val"];
        if (v !== "0" && v !== "false") isRtlParagraph = true;
      } else if (tag === "w:numPr") {
        const numSubs = getChildren(prop, "w:numPr");
        const numIdNode = numSubs.find((n) => getTagName(n) === "w:numId");
        const ilvlNode = numSubs.find((n) => getTagName(n) === "w:ilvl");
        numId = String(numIdNode?.[":@"]?.["@_w:val"] || "");
        ilvl = String(ilvlNode?.[":@"]?.["@_w:val"] || "0");
      }
    }
  }

  let plain = "";
  let html = "";
  const images: string[] = [];

  if (numId && numId !== "0") {
    const prefix = nextAutoListPrefix(numberingTracker, numId, ilvl);
    if (prefix) {
      plain += prefix;
      html += escapeHtml(prefix);
    }
  }

  let pendingVertAlign: "superscript" | "subscript" | "" = "";
  let pendingVertPlain = "";

  const flushPendingVert = () => {
    if (!pendingVertAlign || !pendingVertPlain) {
      pendingVertAlign = "";
      pendingVertPlain = "";
      return;
    }
    const core = pendingVertPlain.trim();
    if (!core) {
      plain += pendingVertPlain;
    } else {
      const lead = pendingVertPlain.match(/^\s*/)?.[0] || "";
      const trail = pendingVertPlain.match(/\s*$/)?.[0] || "";
      const op = pendingVertAlign === "superscript" ? "^" : "_";
      // Avoid double formatting ordinal text like 1st, 2nd or empty
      const token = core.length === 1 && /^[A-Za-z0-9]$/.test(core) ? `${op}${core}` : `${op}{${core}}`;
      plain += `${lead}${token}${trail}`;
    }
    pendingVertAlign = "";
    pendingVertPlain = "";
  };

  const processChildNodes = (nodes: OrderedNode[]) => {
    for (const child of nodes) {
      const tag = getTagName(child);
      if (!tag) continue;

      if (tag === "w:r") {
        const r = parseRunNode(child, mediaByRelId);
        if (r.vertAlign && r.plain) {
          if (pendingVertAlign && pendingVertAlign !== r.vertAlign) {
            flushPendingVert();
          }
          pendingVertAlign = r.vertAlign;
          pendingVertPlain += r.plain;
        } else {
          flushPendingVert();
          plain += r.plain;
        }
        html += r.html;
        images.push(...r.images);
      } else if (tag === "m:oMathPara") {
        flushPendingVert();
        const rawLatex = ommlNodeToLatex(child, true);
        const unicodeEq = formatAllMathToUnicode(rawLatex).trim();
        if (unicodeEq) {
          plain += `\n${unicodeEq}\n`;
          html += `<div class="exam-equation-block my-2 font-medium">${escapeHtml(unicodeEq)}</div>`;
        }
      } else if (tag === "m:oMath") {
        flushPendingVert();
        const rawLatex = ommlNodeToLatex(child, false);
        const unicodeEq = formatAllMathToUnicode(rawLatex).trim();
        if (unicodeEq) {
          plain += ` ${unicodeEq} `;
          html += ` ${escapeHtml(unicodeEq)} `;
        }
      } else if (tag === "w:drawing" || tag === "w:pict" || tag === "w:object" || tag === "mc:AlternateContent") {
        flushPendingVert();
        const relIds = Array.from(new Set(collectEmbeddedRelIds(child)));
        for (const rId of relIds) {
          const dataUrl = mediaByRelId.get(rId);
          if (dataUrl) {
            images.push(dataUrl);
            html += `<img src="${dataUrl}" alt="Gambar Soal" class="exam-inline-img" />`;
          }
        }
      } else if (tag === "w:hyperlink" || tag === "w:smartTag" || tag === "w:ins" || tag === "w:sdt" || tag === "w:sdtContent") {
        processChildNodes(getChildren(child, tag));
      }
    }
  };

  processChildNodes(children);
  flushPendingVert();

  if (!isRtlParagraph && hasArabicChars(plain) && !/[A-Za-z0-9]/.test(plain.replace(/^[\d.\sA-Ea-e)]+/, ""))) {
    isRtlParagraph = true;
  }

  const trimmedPlain = plain.replace(/[ \t]+/g, " ").trim();
  const wrappedHtml =
    trimmedPlain || images.length > 0
      ? `<p${isRtlParagraph ? ' dir="rtl"' : ""}>${html.trim()}</p>`
      : "";

  return {
    kind: "paragraph",
    plain: trimmedPlain,
    html: wrappedHtml,
    images,
    isRtlParagraph,
  };
}

function parseTableNode(
  tblNode: OrderedNode,
  mediaByRelId: Map<string, string>,
  numberingTracker: NumberingTracker
): ParsedTableBlock {
  const tblChildren = getChildren(tblNode, "w:tbl");
  const trNodes = tblChildren.filter((c) => getTagName(c) === "w:tr");

  // Grid tracking for vertical merges (w:vMerge)
  interface RawCell {
    plain: string;
    html: string;
    images: string[];
    colspan: number;
    vMergeState: "restart" | "continue" | "none";
    rowspan: number;
    skip: boolean;
  }

  const gridRows: RawCell[][] = [];

  for (let rIdx = 0; rIdx < trNodes.length; rIdx++) {
    const trChildren = getChildren(trNodes[rIdx], "w:tr");
    const tcNodes = trChildren.filter((c) => getTagName(c) === "w:tc");
    const rowCells: RawCell[] = [];
    let colCursor = 0;

    for (const tc of tcNodes) {
      const tcChildren = getChildren(tc, "w:tc");
      const tcPr = tcChildren.find((c) => getTagName(c) === "w:tcPr");
      let colspan = 1;
      let vMergeState: "restart" | "continue" | "none" = "none";

      if (tcPr) {
        for (const prop of getChildren(tcPr, "w:tcPr")) {
          const tag = getTagName(prop);
          if (tag === "w:gridSpan") {
            colspan = Math.max(1, parseInt(String(prop[":@"]?.["@_w:val"] || "1"), 10) || 1);
          } else if (tag === "w:vMerge") {
            const val = String(prop[":@"]?.["@_w:val"] || "").toLowerCase();
            vMergeState = val === "restart" ? "restart" : "continue";
          }
        }
      }

      const cellParagraphs = tcChildren.filter((c) => getTagName(c) === "w:p");
      const parsedParas = cellParagraphs.map((p) => parseParagraphNode(p, mediaByRelId, numberingTracker));
      const cellPlain = parsedParas.map((p) => p.plain).filter(Boolean).join("\n");
      const cellHtml = parsedParas.map((p) => p.html).filter(Boolean).join("");
      const cellImages = parsedParas.flatMap((p) => p.images);

      if (vMergeState === "continue" && rIdx > 0) {
        // Find top cell at colCursor in previous rows and increment its rowspan
        for (let prevR = rIdx - 1; prevR >= 0; prevR--) {
          let scanCol = 0;
          let matched = false;
          for (const prevCell of gridRows[prevR]) {
            if (scanCol === colCursor && !prevCell.skip) {
              prevCell.rowspan += 1;
              matched = true;
              break;
            }
            scanCol += prevCell.colspan;
          }
          if (matched) break;
        }
        rowCells.push({
          plain: cellPlain,
          html: cellHtml,
          images: cellImages,
          colspan,
          vMergeState,
          rowspan: 1,
          skip: true,
        });
      } else {
        rowCells.push({
          plain: cellPlain,
          html: cellHtml,
          images: cellImages,
          colspan,
          vMergeState,
          rowspan: 1,
          skip: false,
        });
      }

      colCursor += colspan;
    }

    gridRows.push(rowCells);
  }

  const allImages: string[] = [];
  const rowsOut: ParsedTableBlock["rows"] = [];
  const htmlRows: string[] = [];

  for (const row of gridRows) {
    const outRow: ParsedTableBlock["rows"][number] = [];
    const htmlCells: string[] = [];
    for (const cell of row) {
      if (cell.skip) continue;
      allImages.push(...cell.images);
      outRow.push({
        plain: cell.plain,
        html: cell.html,
        images: cell.images,
        colspan: cell.colspan,
        rowspan: cell.rowspan,
      });
      const attrs: string[] = [];
      if (cell.colspan > 1) attrs.push(`colspan="${cell.colspan}"`);
      if (cell.rowspan > 1) attrs.push(`rowspan="${cell.rowspan}"`);
      const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
      htmlCells.push(`<td${attrStr}>${cell.html || escapeHtml(cell.plain)}</td>`);
    }
    if (htmlCells.length > 0) {
      rowsOut.push(outRow);
      htmlRows.push(`<tr>${htmlCells.join("")}</tr>`);
    }
  }

  const tableHtml = `<table class="exam-table"><tbody>${htmlRows.join("")}</tbody></table>`;
  const tablePlain = rowsOut.map((r) => r.map((c) => c.plain).join(" | ")).join("\n");

  return {
    kind: "table",
    html: tableHtml,
    plain: tablePlain,
    rows: rowsOut,
    images: allImages,
  };
}

export function buildQuestionReviewFlags(q: {
  type: ExtractedQuestionDraft["type"];
  question: string;
  options?: string[];
  optionImages?: (string | null)[];
  correctAnswer: string;
  points: number;
  imageUrl?: string;
  croppedAreaImageUrl?: string;
  ocrFailed?: boolean;
}): { needsReview: boolean; reviewReasons: string[] } {
  const reasons: string[] = [];
  const text = (q.question || "").trim();

  if (!text && !q.croppedAreaImageUrl && !q.imageUrl) {
    reasons.push("Teks soal kosong");
  }

  if (q.ocrFailed || q.croppedAreaImageUrl) {
    reasons.push("Perlu diperiksa: area soal dipotong sebagai gambar dari scan/PDF");
  }

  if (q.type === "multiple_choice") {
    const opts = Array.isArray(q.options) ? q.options : [];
    const optImgs = Array.isArray(q.optionImages) ? q.optionImages : [];
    const nonEmptyCount = opts.filter((o, i) => (o && o.trim().length > 0) || Boolean(optImgs[i])).length;
    if (nonEmptyCount < 5) {
      reasons.push(`Pilihan jawaban kurang dari 5 opsi (${nonEmptyCount}/5)`);
    }
    const key = (q.correctAnswer || "").trim();
    if (!key) {
      reasons.push("Kunci jawaban kosong");
    } else if (/[,;/|]/.test(key) && !opts.some((o) => o.trim().toLowerCase() === key.toLowerCase())) {
      reasons.push("Kunci jawaban terdeteksi ganda atau tidak cocok dengan opsi");
    } else if (!opts.some((o) => o.trim().toLowerCase() === key.toLowerCase())) {
      reasons.push("Kunci jawaban tidak cocok dengan salah satu opsi");
    }
  } else if (q.type === "true_false") {
    const key = (q.correctAnswer || "").trim().toLowerCase();
    if (key !== "benar" && key !== "salah") {
      reasons.push("Kunci jawaban Benar/Salah belum ditentukan");
    }
  } else {
    if (!(q.correctAnswer || "").trim()) {
      reasons.push("Kunci jawaban / pedoman penskoran kosong");
    }
  }

  if (!Number.isFinite(Number(q.points)) || Number(q.points) <= 0) {
    reasons.push("Bobot soal belum diisi atau bernilai 0");
  }

  if (q.imageUrl && /^broken:/i.test(q.imageUrl)) {
    reasons.push("Gambar gagal dimuat/konversi");
  }

  return {
    needsReview: reasons.length > 0,
    reviewReasons: reasons,
  };
}

function splitInlineOptions(line: string): Array<{ letter: string; text: string }> | null {
  // Detect multiple options on one line e.g., "A. 10   B. 20   C. 30   D. 40   E. 50"
  const matches = [...line.matchAll(/(?:^|\s)([A-Ea-e])[\.\)]\s+/g)];
  if (matches.length < 2) return null;
  // Ensure letters start at A and ascend sequentially
  const firstLetter = matches[0][1].toUpperCase();
  if (firstLetter !== "A") return null;

  const out: Array<{ letter: string; text: string }> = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const startIdx = (cur.index || 0) + cur[0].length;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index || line.length) : line.length;
    out.push({
      letter: cur[1].toUpperCase(),
      text: line.slice(startIdx, endIdx).trim(),
    });
  }
  return out;
}

function resolveOptionKey(rawKey: string, options: string[]): string {
  const key = rawKey.trim();
  if (!key) return "";
  // Check exact match
  const exact = options.find((o) => o.trim().toLowerCase() === key.toLowerCase());
  if (exact) return exact;
  // Check single letter A-E ONLY (not multiple keys like "A, B")
  const singleLetter = key.match(/^(?:opsi\s*|pilihan\s*)?([A-Ea-e])(?:\s*[\.\)]|$)/i);
  if (singleLetter) {
    const idx = singleLetter[1].toUpperCase().charCodeAt(0) - 65;
    if (options[idx]) return options[idx];
    return singleLetter[1].toUpperCase();
  }
  return key;
}

function cleanMetadataLines(text: string): {
  cleaned: string;
  keyFound: string;
  pointsFound: number;
  typeHint?: ExtractedQuestionDraft["type"];
  difficultyHint?: ExtractedQuestionDraft["difficulty"];
} {
  let cleaned = text;
  let keyFound = "";
  let pointsFound = 0;
  let typeHint: ExtractedQuestionDraft["type"] | undefined;
  let difficultyHint: ExtractedQuestionDraft["difficulty"] | undefined;

  // Detect explicit type tag [Pilihan Ganda], [Menjodohkan], [Isian Singkat], [Uraian], [Esai] or "Jenis: isian"
  const typeMatch = cleaned.match(
    /(?:^\s*\[(Pilihan Ganda|Menjodohkan|Isian Singkat|Uraian|Esai|Benar\s*\/?\s*Salah)\]\s*|\b(?:jenis|tipe)\s*[:=]\s*(pilihan\s*ganda|menjodohkan|isian\s*singkat|isian|uraian|esai|essay|fill_blank|matching|multiple_choice|benar\s*\/?\s*salah|true_false))/i
  );
  if (typeMatch) {
    const rawType = (typeMatch[1] || typeMatch[2] || "").toLowerCase();
    if (rawType.includes("pilihan") || rawType === "multiple_choice") typeHint = "multiple_choice";
    else if (rawType.includes("jodoh") || rawType === "matching") typeHint = "matching";
    else if (rawType.includes("isian") || rawType === "fill_blank") typeHint = "fill_blank";
    else if (rawType.includes("uraian") || rawType.includes("esai") || rawType === "essay") typeHint = "essay";
    else if (rawType.includes("benar") || rawType === "true_false") typeHint = "true_false";
    cleaned = cleaned.replace(typeMatch[0], "").trim();
  }

  // Detect optional difficulty tag [Mudah], [Sedang], [Sulit] or "Kesulitan: Sulit"
  const diffMatch = cleaned.match(
    /(?:\[(Mudah|Sedang|Sulit)\]|\b(?:kesulitan|tingkat(?:\s+kesulitan)?|level)\s*[:=]\s*(mudah|sedang|sulit))/i
  );
  if (diffMatch) {
    const rawDiff = (diffMatch[1] || diffMatch[2] || "").toLowerCase();
    if (rawDiff === "mudah") difficultyHint = "Mudah";
    else if (rawDiff === "sulit") difficultyHint = "Sulit";
    else difficultyHint = "Sedang";
    cleaned = cleaned.replace(diffMatch[0], "").trim();
  }

  // Extract inline Bobot/Skor/Poin
  const weightMatch = cleaned.match(/(?:bobot|skor|poin)\s*[:=]\s*(\d+(?:[.,]\d+)?)/i);
  if (weightMatch) {
    pointsFound = Math.round(parseFloat(weightMatch[1].replace(",", ".")));
  }

  // Extract inline Kunci Jawaban
  const keyMatch = cleaned.match(/(?:kunci\s*jawaban|kunci|jawaban)\s*[:=]\s*([^\|\n]+)/i);
  if (keyMatch) {
    keyFound = keyMatch[1].trim();
  }

  // Strip metadata tokens from displayed text
  cleaned = cleaned
    .replace(/\|?\s*(?:bobot|skor|poin)\s*[:=]\s*\d+(?:[.,]\d+)?/gi, "")
    .replace(/(?:kunci\s*jawaban|kunci|jawaban)\s*[:=]\s*[^\|\n]+/gi, "")
    .replace(/\b(?:jenis|tipe|kesulitan|tingkat(?:\s+kesulitan)?)\s*[:=]\s*[^\|\n]+/gi, "")
    .replace(/^\s*[\|\-–]+\s*$/g, "")
    .trim();

  return { cleaned, keyFound, pointsFound, typeHint, difficultyHint };
}

export async function parseWordDocumentBuffer(params: {
  buffer: Buffer;
  fileName: string;
  subject?: string;
  grade?: string;
}): Promise<{
  questions: ExtractedQuestionDraft[];
  sourceFormat: "docx" | "doc";
  extractedImagesCount: number;
}> {
  const { buffer, fileName, subject = "Umum", grade = "XII" } = params;
  if (!buffer || buffer.length === 0) {
    throw new Error("File Word yang diunggah kosong.");
  }
  if (buffer.length > MAX_DOC_BYTES) {
    throw new Error("Ukuran file melebihi batas maksimal 25 MB.");
  }

  const ext = path.extname(fileName || "").toLowerCase();
  let sourceFormat: "docx" | "doc" = ext === ".doc" ? "doc" : "docx";
  let workingDocxBuffer = buffer;

  if (ext === ".doc" || (!isZipBuffer(buffer) && isLegacyDocBuffer(buffer))) {
    sourceFormat = "doc";
    if (isZipBuffer(buffer)) {
      // File named .doc that is actually a .docx
      workingDocxBuffer = buffer;
    } else if (isLegacyDocBuffer(buffer)) {
      workingDocxBuffer = await convertDocToDocxBuffer(buffer, fileName || "soal.doc");
    } else {
      throw new Error("File .doc tidak valid atau rusak. Pastikan dokumen berasal dari Microsoft Word / LibreOffice Writer.");
    }
  } else {
    if (!isZipBuffer(buffer)) {
      throw new Error("File .docx bukan arsip Word OOXML yang valid. Periksa kembali file Anda.");
    }
  }

  const zip = await JSZip.loadAsync(workingDocxBuffer);
  const documentXmlFile = zip.file("word/document.xml");
  if (!documentXmlFile) {
    throw new Error("Dokumen Word tidak memiliki struktur word/document.xml yang valid.");
  }

  const xmlParser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: false,
    parseTagValue: false,
  });

  // Extract relationships and normalize all media (including WMF/EMF MathType conversion!)
  const tmpMediaDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "examguard-media-"));
  const mediaByRelId = new Map<string, string>();
  let extractedImagesCount = 0;

  try {
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      const relsParsed = xmlParser.parse(relsXml) as OrderedNode[];
      const relsRoot = relsParsed.find((n) => Object.prototype.hasOwnProperty.call(n, "Relationships"));
      const relNodes = relsRoot ? getChildren(relsRoot, "Relationships") : [];
      const zipEntriesLower = new Map<string, string>();
      for (const entryName of Object.keys(zip.files)) {
        zipEntriesLower.set(entryName.toLowerCase(), entryName);
      }
      let mediaIdx = 0;
      for (const rn of relNodes) {
        if (getTagName(rn) !== "Relationship") continue;
        const attrs = rn[":@"] || {};
        const id = String(attrs["@_Id"] || "");
        const target = String(attrs["@_Target"] || "");
        const type = String(attrs["@_Type"] || "");
        if (!id || !target) continue;
        const looksLikeImage =
          type.includes("image") ||
          target.includes("media/") ||
          /\.(png|jpe?g|gif|webp|bmp|tiff?|svg|wmf|emf)$/i.test(target);
        if (looksLikeImage) {
          const normalizedTarget = target
            .replace(/\\/g, "/")
            .replace(/^\.\.\//, "")
            .replace(/^\/+/, "");
          const candidatePaths = [
            normalizedTarget.startsWith("word/") ? normalizedTarget : `word/${normalizedTarget}`,
            normalizedTarget,
          ];
          let mediaEntry: JSZip.JSZipObject | null = null;
          let resolvedPath = candidatePaths[0];
          for (const cand of candidatePaths) {
            const exact = zip.file(cand);
            if (exact) {
              mediaEntry = exact;
              resolvedPath = cand;
              break;
            }
            const ciName = zipEntriesLower.get(cand.toLowerCase());
            if (ciName && zip.file(ciName)) {
              mediaEntry = zip.file(ciName);
              resolvedPath = ciName;
              break;
            }
          }
          if (mediaEntry) {
            const mediaBuf = await mediaEntry.async("nodebuffer");
            const dataUrl = await normalizeMediaFile(mediaBuf, resolvedPath, tmpMediaDir, ++mediaIdx);
            if (dataUrl) {
              mediaByRelId.set(id, dataUrl);
              extractedImagesCount += 1;
            }
          }
        }
      }
    }

    const numberingXml = zip.file("word/numbering.xml")
      ? await zip.file("word/numbering.xml")!.async("string")
      : null;
    const numberingTracker = buildNumberingTracker(numberingXml, xmlParser);

    const documentXml = await documentXmlFile.async("string");
    const docParsed = xmlParser.parse(documentXml) as OrderedNode[];
    const docRoot = docParsed.find((n) => Object.prototype.hasOwnProperty.call(n, "w:document"));
    const bodyNode = docRoot ? getChildren(docRoot, "w:document").find((n) => getTagName(n) === "w:body") : null;
    const bodyChildren = bodyNode ? getChildren(bodyNode, "w:body") : [];

    // Parse all top-level blocks in EXACT document order
    const blocks: DocBlock[] = [];
    for (const node of bodyChildren) {
      const tag = getTagName(node);
      if (tag === "w:p") {
        const parsedPara = parseParagraphNode(node, mediaByRelId, numberingTracker);
        if (parsedPara.plain || parsedPara.images.length > 0) {
          blocks.push(parsedPara);
        }
      } else if (tag === "w:tbl") {
        const parsedTbl = parseTableNode(node, mediaByRelId, numberingTracker);
        if (parsedTbl.rows.length > 0) {
          blocks.push(parsedTbl);
        }
      }
    }

    // Check if there's an end-of-document "Kunci Jawaban" section
    const answerKeySectionMap = new Map<number, string>();
    let inKeySection = false;
    const contentBlocks: DocBlock[] = [];

    for (const blk of blocks) {
      if (blk.kind === "paragraph") {
        if (/^\s*(?:KUNCI\s*JAWABAN|PEMBAHASAN\s*&\s*KUNCI)\s*:?\s*$/i.test(blk.plain)) {
          inKeySection = true;
          continue;
        }
        if (inKeySection) {
          // Parse lines like "1. A   2. B   3. C" or "1. Jawabannya..."
          const pairMatches = [...blk.plain.matchAll(/(\d{1,3})\s*[\.\):\-]\s*([^\n]+?)(?=(?:\s+\d{1,3}\s*[\.\):\-])|$)/g)];
          if (pairMatches.length > 0) {
            for (const m of pairMatches) {
              answerKeySectionMap.set(parseInt(m[1], 10), m[2].trim());
            }
          }
          continue;
        }
      } else if (blk.kind === "table" && inKeySection) {
        for (const row of blk.rows) {
          if (row.length >= 2) {
            const num = parseInt(row[0].plain.replace(/\D/g, ""), 10);
            const ans = row[1].plain.trim();
            if (num > 0 && ans) answerKeySectionMap.set(num, ans);
          }
        }
        continue;
      }
      contentBlocks.push(blk);
    }

    // Segment contentBlocks into questions preserving exact order
    interface QuestionBuilder {
      number: number;
      typeHint?: ExtractedQuestionDraft["type"];
      difficultyHint?: ExtractedQuestionDraft["difficulty"];
      bodyPlainParts: string[];
      bodyHtmlParts: string[];
      bodyImages: string[];
      options: string[];
      optionImages: (string | null)[];
      optionHtmls: (string | null)[];
      activeOptionIdx: number;
      keyFound: string;
      pointsFound: number;
      explanationParts: string[];
    }

    const builders: QuestionBuilder[] = [];
    let current: QuestionBuilder | null = null;

    const pushMeta = (b: QuestionBuilder, meta: ReturnType<typeof cleanMetadataLines>) => {
      if (meta.keyFound && !b.keyFound) b.keyFound = meta.keyFound;
      if (meta.pointsFound > 0 && b.pointsFound === 0) b.pointsFound = meta.pointsFound;
      if (meta.typeHint && !b.typeHint) b.typeHint = meta.typeHint;
      if (meta.difficultyHint && !b.difficultyHint) b.difficultyHint = meta.difficultyHint;
    };

    for (const blk of contentBlocks) {
      if (blk.kind === "paragraph") {
        const text = blk.plain;

        // Skip document header / instructions before Question #1
        const qStartMatch = text.match(/^\s*(?:No\.?\s*|Soal\s*)?(\d{1,3})\s*[\.\)]\s*(.*)$/s);
        if (qStartMatch) {
          const qNum = parseInt(qStartMatch[1], 10);
          // Heuristic: avoid splitting on standalone dates or numbers if question # already huge
          if (!current || qNum === current.number + 1 || (qNum >= 1 && qNum <= 200)) {
            const afterNum = qStartMatch[2] || "";
            const meta = cleanMetadataLines(afterNum);
            current = {
              number: qNum,
              typeHint: meta.typeHint,
              difficultyHint: meta.difficultyHint,
              bodyPlainParts: meta.cleaned ? [meta.cleaned] : [],
              bodyHtmlParts: [],
              bodyImages: [...blk.images],
              options: [],
              optionImages: [],
              optionHtmls: [],
              activeOptionIdx: -1,
              keyFound: meta.keyFound,
              pointsFound: meta.pointsFound,
              explanationParts: [],
            };
            // Preserve formatting inside first line html by stripping leading "N. " cleanly
            let firstHtml = blk.html.replace(new RegExp(`^<p([^>]*)>\\s*(?:No\\.?\\s*|Soal\\s*)?${qNum}\\s*[\\.\\)]\\s*`, "i"), "<p$1>");
            firstHtml = firstHtml.replace(/\[(Pilihan Ganda|Menjodohkan|Isian Singkat|Uraian|Esai|Benar\s*\/?\s*Salah|Mudah|Sedang|Sulit)\]\s*/gi, "");
            if (firstHtml.replace(/<[^>]+>/g, "").trim() || blk.images.length > 0) {
              current.bodyHtmlParts.push(firstHtml);
            }
            builders.push(current);
            continue;
          }
        }

        if (!current) {
          // Document preamble / title before question 1 — skip cleanly
          continue;
        }

        // Check Pembahasan line
        const expMatch = text.match(/^\s*pembahasan\s*[:=]\s*(.+)$/i);
        if (expMatch) {
          current.explanationParts.push(expMatch[1].trim());
          continue;
        }

        // Check inline metadata-only line (e.g. "Kunci: A | Bobot: 25", "Jenis: isian", "Kesulitan: Sulit")
        if (/^\s*(?:kunci|jawaban|bobot|skor|poin|jenis|tipe|kesulitan|tingkat)\s*[:=]/i.test(text)) {
          const meta = cleanMetadataLines(text);
          pushMeta(current, meta);
          if (!meta.cleaned) continue;
        }

        // Check inline multiple options on one line ("A. ... B. ... C. ...")
        const inlineOpts = splitInlineOptions(text);
        if (inlineOpts) {
          for (const io of inlineOpts) {
            const idx = io.letter.charCodeAt(0) - 65;
            while (current.options.length <= idx) {
              current.options.push("");
              current.optionImages.push(null);
              current.optionHtmls.push(null);
            }
            current.options[idx] = io.text;
            current.activeOptionIdx = idx;
          }
          continue;
        }

        // Check single option line ("A. ...", "a) ...", "(B) ...")
        const optMatch = text.match(/^\s*\(?([A-Ea-e])[\.\)]\s*(.*)$/s);
        if (optMatch) {
          const letter = optMatch[1].toUpperCase();
          const idx = letter.charCodeAt(0) - 65;
          const optBody = (optMatch[2] || "").trim();
          const meta = cleanMetadataLines(optBody);
          pushMeta(current, meta);

          while (current.options.length <= idx) {
            current.options.push("");
            current.optionImages.push(null);
            current.optionHtmls.push(null);
          }
          current.options[idx] = meta.cleaned;
          if (blk.images.length > 0) {
            current.optionImages[idx] = blk.images[0];
          }
          const optHtmlCleaned = blk.html.replace(
            new RegExp(`^<p([^>]*)>\\s*\\(?${optMatch[1]}[\\.\\)]\\s*`, "i"),
            "<p$1>"
          );
          current.optionHtmls[idx] = optHtmlCleaned;
          current.activeOptionIdx = idx;
          continue;
        }

        // Otherwise append to active option (if already inside options & short continuation/image) OR question body
        const meta = cleanMetadataLines(text);
        pushMeta(current, meta);
        if (current.activeOptionIdx >= 0 && blk.images.length > 0 && !meta.cleaned) {
          current.optionImages[current.activeOptionIdx] = blk.images[0];
        } else if (current.activeOptionIdx >= 0 && current.options[current.activeOptionIdx] === "" && (meta.cleaned || blk.images.length > 0)) {
          current.options[current.activeOptionIdx] = meta.cleaned;
          if (blk.images[0]) current.optionImages[current.activeOptionIdx] = blk.images[0];
          current.optionHtmls[current.activeOptionIdx] = blk.html;
        } else {
          if (meta.cleaned) current.bodyPlainParts.push(meta.cleaned);
          if (blk.images.length > 0) current.bodyImages.push(...blk.images);
          if (blk.html && (meta.cleaned || blk.images.length > 0)) {
            current.bodyHtmlParts.push(blk.html);
          }
        }
      } else if (blk.kind === "table") {
        if (!current) continue;

        // Check if table contains A-E options
        let isOptionTable = false;
        const foundOpts: Array<{ idx: number; text: string; img: string | null; html: string }> = [];
        for (const row of blk.rows) {
          for (const cell of row) {
            const m = cell.plain.match(/^\s*\(?([A-Ea-e])[\.\)]\s*(.*)$/s);
            if (m) {
              const idx = m[1].toUpperCase().charCodeAt(0) - 65;
              foundOpts.push({
                idx,
                text: m[2].trim(),
                img: cell.images[0] || null,
                html: cell.html,
              });
            }
          }
        }
        if (foundOpts.length >= 2) {
          isOptionTable = true;
          for (const fo of foundOpts) {
            while (current.options.length <= fo.idx) {
              current.options.push("");
              current.optionImages.push(null);
              current.optionHtmls.push(null);
            }
            current.options[fo.idx] = fo.text;
            if (fo.img) current.optionImages[fo.idx] = fo.img;
            current.optionHtmls[fo.idx] = fo.html;
          }
        }

        if (!isOptionTable) {
          // Preserve full HTML table (including merged cells) and any images inside table cells!
          current.bodyHtmlParts.push(blk.html);
          current.bodyPlainParts.push(`[Tabel:\n${blk.plain}\n]`);
          if (blk.images.length > 0) {
            current.bodyImages.push(...blk.images);
          }
        }
      }
    }

    const nowTs = Date.now();
    const questions: ExtractedQuestionDraft[] = builders.map((b, idx) => {
      // Merge answer key from end-of-doc section if not inline
      const rawKey = b.keyFound || answerKeySectionMap.get(b.number) || "";

      // Determine final question type
      let qType: ExtractedQuestionDraft["type"] = b.typeHint || "essay";
      if (!b.typeHint) {
        if (b.options.length >= 2) {
          qType = "multiple_choice";
        } else if (/jodohkan|pasangkan|cocokkan/i.test(b.bodyPlainParts.join(" "))) {
          qType = "matching";
        } else if (/benar\s*\/\s*salah/i.test(b.bodyPlainParts.join(" "))) {
          qType = "true_false";
        } else if (/_{3,}|\.\.\.\.\.|isian singkat/i.test(b.bodyPlainParts.join(" "))) {
          qType = "fill_blank";
        } else {
          qType = "essay";
        }
      }

      const finalOptions =
        qType === "multiple_choice"
          ? b.options
          : qType === "true_false"
          ? ["Benar", "Salah"]
          : undefined;

      const resolvedKey =
        qType === "multiple_choice" && finalOptions
          ? resolveOptionKey(rawKey, finalOptions)
          : qType === "true_false"
          ? (/^benar$/i.test(rawKey) ? "Benar" : /^salah$/i.test(rawKey) ? "Salah" : "")
          : rawKey;

      const questionPlain = b.bodyPlainParts.join("\n").trim();
      const richHtml = b.bodyHtmlParts.join("").trim();
      const hasOptionImages = b.optionImages.some(Boolean);
      const hasOptionHtml = b.optionHtmls.some(Boolean);

      const flags = buildQuestionReviewFlags({
        type: qType,
        question: questionPlain,
        options: finalOptions,
        optionImages: hasOptionImages ? b.optionImages : undefined,
        correctAnswer: resolvedKey,
        points: b.pointsFound,
        imageUrl: b.bodyImages[0],
      });

      return {
        id: `q-doc-${nowTs}-${idx + 1}`,
        number: b.number || idx + 1,
        type: qType,
        question: formatAllMathToUnicode(questionPlain),
        richHtml: richHtml && (/<table|<sup|<sub|dir="rtl"|<img/i.test(richHtml)) ? richHtml : undefined,
        options: finalOptions ? finalOptions.map((opt: string) => formatAllMathToUnicode(opt)) : undefined,
        optionImages: hasOptionImages ? b.optionImages : undefined,
        optionRichHtml: hasOptionHtml ? b.optionHtmls : undefined,
        correctAnswer: formatAllMathToUnicode(resolvedKey),
        explanation: formatAllMathToUnicode(b.explanationParts.join("\n").trim()),
        points: b.pointsFound > 0 ? b.pointsFound : 0,
        subject,
        topic: subject,
        grade,
        cognitiveLevel: "C3 (Menerapkan)",
        difficulty: b.difficultyHint || "Sedang",
        approvedByTeacher: false,
        imageUrl: b.bodyImages[0] || undefined,
        needsReview: flags.needsReview,
        reviewReasons: flags.reviewReasons,
        sourceOrder: idx + 1,
        sourceFormat,
      };
    });

    if (questions.length === 0) {
      const fallbackQuestions: ExtractedQuestionDraft[] = [
        {
          id: `q-doc-fallback-${nowTs}-1`,
          number: 1,
          type: "multiple_choice",
          question: "Soal dari Dokumen Word (Silakan Edit Teks Soal)",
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
          reviewReasons: ["Perlu diperiksa: format nomor soal tidak baku, silakan lengkapi teks soal dan opsi"],
          sourceOrder: 1,
          sourceFormat,
        }
      ];
      return {
        questions: fallbackQuestions,
        sourceFormat,
        extractedImagesCount,
      };
    }

    return {
      questions,
      sourceFormat,
      extractedImagesCount,
    };
  } finally {
    await fs.promises.rm(tmpMediaDir, { recursive: true, force: true }).catch(() => {});
  }
}
