import React, { useMemo, useRef, useEffect } from 'react';
import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';
import { X, ZoomIn } from 'lucide-react';
import { formatAllMathToUnicode } from '../utils/mathToUnicode';

interface RichContentRendererProps {
  text?: string;
  richHtml?: string;
  className?: string;
  onImageClick?: (src: string, alt?: string) => void;
}

const ARABIC_RUN_RE =
  /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:[\s\u060C\u061B\u061F\u0640.,!؟،]*[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*)/g;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unescapeBasicEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function renderLatexChunk(latexRaw: string, displayMode: boolean): string {
  const latex = unescapeBasicEntities(latexRaw).trim();
  if (!latex) return '';
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code class="px-1 py-0.5 rounded bg-rose-500/15 text-rose-400 font-mono text-xs">${escapeHtml(latex)}</code>`;
  }
}

const UNICODE_SUPER_TO_ASCII: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
  'ⁿ': 'n',
  'ⁱ': 'i',
};

const BARE_LATEX_SYMBOL_RE =
  '(?:\\\\mathbb\\{[A-Za-z]+\\}|\\\\(?:alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|times|div|pm|mp|leq|geq|neq|approx|equiv|propto|infty|cdot|cdots|ldots|in|notin|subset|subseteq|supset|supseteq|cap|cup|emptyset|forall|exists|nabla|partial|angle|perp|parallel|triangle|therefore|because|to|rightarrow|leftarrow|leftrightarrow|Rightarrow|Leftrightarrow)\\b)';

const AUTO_MATH_TOKEN_RE = new RegExp(
  [
    // 1. Bare \ce{...}
    '\\\\ce\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}',
    // 2. Bare \frac{...}{...} / \binom{...}{...}
    '\\\\(?:frac|dfrac|tfrac|binom)\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}',
    // 3. Bare \sqrt[n]{...} or \sqrt{...}
    '\\\\sqrt(?:\\[[^\\]]+\\])?\\{[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}',
    // 4. Bare \vec{...}, \bar{...}, \hat{...}, \overline{...}, \underline{...}
    '\\\\(?:vec|bar|hat|tilde|dot|overline|underline)\\{[^{}]*\\}',
    // 5. Bare \sum / \int / \lim / \prod with limits
    '\\\\(?:sum|prod|int|iint|oint|lim)(?:_(?:\\{[^{}]+\\}|[A-Za-z0-9]+))?(?:\\^(?:\\{[^{}]+\\}|[A-Za-z0-9+-]+))?',
    // 6. Plain exponent (with optional subscript), e.g. x^2, 2^{n+1}, 10^{-5}, 10^-5, (x+1)^2, x_1^2, 2^(n+1)
    '(?:\\\\(?:log|ln|lim)|\\([^()\\n]{1,24}\\)|[A-Za-z0-9\\u03B1-\\u03C9\\u0391-\\u03A9\\]])(?:_(?:\\{[^{}\\n]+\\}|[A-Za-z0-9+-]+))?\\^(?:\\{[^{}\\n]+\\}|\\([^()\\n]+\\)|[+-]?[A-Za-z0-9]+)',
    // 7. Plain subscript on short math/log token, e.g. x_1, a_{n-1}, \log_2
    '(?:\\\\(?:log|ln|lim)|\\b[A-Za-z0-9]{1,3})_(?:\\{[^{}\\n]+\\}|[A-Za-z0-9+-]+)',
    // 8. Unicode powers like 2⁵, 10⁻⁵, x², xⁿ (keep common units mm²/cm²/m²/km² plain)
    '(?!\\b(?:mm|cm|dm|m|dam|hm|km)[²³]\\b)(?:\\([^()\\n]{1,18}\\)|[A-Za-z0-9])[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+',
    // 9. Radicals √16, √(x+1), ∛27, ∛(x+1)
    '[√∛](?:\\([^()\\n]+\\)|[A-Za-z0-9]+)',
    // 10. Standalone bare LaTeX symbols like \alpha, \times, \leq, \mathbb{R}
    BARE_LATEX_SYMBOL_RE,
  ].join('|'),
  'g'
);

function normalizeAutoMathToLatex(rawToken: string): string {
  let token = unescapeBasicEntities(rawToken).trim();
  // Convert √(...) / √x and ∛(...) / ∛x
  token = token
    .replace(/^√\(([^()]+)\)$/, '\\sqrt{$1}')
    .replace(/^√([A-Za-z0-9]+)$/, '\\sqrt{$1}')
    .replace(/^∛\(([^()]+)\)$/, '\\sqrt[3]{$1}')
    .replace(/^∛([A-Za-z0-9]+)$/, '\\sqrt[3]{$1}');

  // Convert Unicode superscript tail to ^{...}
  token = token.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+)$/, (supRun) => {
    const ascii = [...supRun].map((c) => UNICODE_SUPER_TO_ASCII[c] || c).join('');
    return `^{${ascii}}`;
  });

  // Normalize ^(expr) or ^-5 to ^{expr} / ^{-5}
  token = token
    .replace(/\^\(([^()]+)\)/g, '^{$1}')
    .replace(/\^([+-]?[A-Za-z0-9]{2,}|[+-][A-Za-z0-9])/g, '^{$1}')
    .replace(/_\(([^()]+)\)/g, '_{$1}')
    .replace(/_([+-]?[A-Za-z0-9]{2,}|[+-][A-Za-z0-9])/g, '_{$1}');

  return token;
}

function cleanPlainMathWithoutCaretsOrDollars(text: string): string {
  if (!text) return '';
  let cleaned = text
    .replace(/([A-Za-z0-9\)])\^([0-9+-]+)/g, '$1<sup>$2</sup>')
    .replace(/([A-Za-z0-9\)])\^\{([^}]+)\}/g, '$1<sup>$2</sup>')
    .replace(/([A-Za-z0-9\)])\^([A-Za-z])/g, '$1<sup>$2</sup>')
    .replace(/(?<!\\)\$/g, '');
  return cleaned;
}

function renderPlainWithAutoMathAndArabic(textSegment: string): string {
  if (!textSegment) return '';
  const sanitized = cleanPlainMathWithoutCaretsOrDollars(textSegment);
  AUTO_MATH_TOKEN_RE.lastIndex = 0;
  let out = '';
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = AUTO_MATH_TOKEN_RE.exec(sanitized)) !== null) {
    if (match.index > lastIdx) {
      out += wrapArabicRuns(sanitized.slice(lastIdx, match.index));
    }
    const latex = normalizeAutoMathToLatex(match[0]);
    out += renderLatexChunk(latex, false);
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < sanitized.length) {
    out += wrapArabicRuns(sanitized.slice(lastIdx));
  }

  return out;
}

function renderMathAndArabicInTextSegment(segment: string): string {
  if (!segment) return '';
  const converted = formatAllMathToUnicode(segment);
  return wrapArabicRuns(escapeHtml(converted));
}

function wrapArabicRuns(textSegment: string): string {
  return textSegment.replace(ARABIC_RUN_RE, (m) => `<span dir="rtl" class="rtl-arabic">${m}</span>`);
}

function sanitizeAllowedHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  // Remove dangerous tags completely
  let clean = rawHtml
    .replace(/<(script|style|iframe|object|embed|form|link|meta|base|svg)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, '');

  // Remove inline event handlers and unsafe protocols
  clean = clean
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/data\s*:\s*text\/html/gi, '');

  // Strip tags not in allowlist, preserving content
  const allowedTags = new Set([
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    'sup',
    'sub',
    'span',
    'div',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'ul',
    'ol',
    'li',
    'img',
  ]);

  clean = clean.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, tagNameRaw, attrsRaw) => {
    const tag = String(tagNameRaw).toLowerCase();
    if (!allowedTags.has(tag)) return '';
    if (full.startsWith('</')) return `</${tag}>`;

    // Filter safe attributes only
    const safeAttrs: string[] = [];
    if (tag === 'td' || tag === 'th') {
      const colspanM = attrsRaw.match(/\bcolspan\s*=\s*["']?(\d+)["']?/i);
      const rowspanM = attrsRaw.match(/\browspan\s*=\s*["']?(\d+)["']?/i);
      if (colspanM) safeAttrs.push(`colspan="${colspanM[1]}"`);
      if (rowspanM) safeAttrs.push(`rowspan="${rowspanM[1]}"`);
    }
    if (tag === 'p' || tag === 'span' || tag === 'div' || tag === 'td' || tag === 'th') {
      const dirM = attrsRaw.match(/\bdir\s*=\s*["']?(rtl|ltr)["']?/i);
      if (dirM) safeAttrs.push(`dir="${dirM[1].toLowerCase()}"`);
    }
    if (tag === 'table') {
      safeAttrs.push('class="exam-table"');
    }
    if (tag === 'img') {
      const srcM = attrsRaw.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      const altM = attrsRaw.match(/\balt\s*=\s*["']([^"']*)["']/i);
      const src = srcM?.[1] || '';
      if (!/^(data:image\/|https?:\/\/|\/)/i.test(src)) {
        return '';
      }
      safeAttrs.push(`src="${src}"`);
      safeAttrs.push(`alt="${escapeHtml(altM?.[1] || 'Gambar Soal')}"`);
      safeAttrs.push('class="exam-inline-img"');
      return `<img ${safeAttrs.join(' ')} />`;
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    return tag === 'br' ? '<br/>' : `<${tag}${attrStr}>`;
  });

  // Render math & RTL Arabic inside text segments outside HTML tags
  return clean.replace(/(^|>)([^<]+)/g, (_full, prefix, textPart) => {
    return `${prefix}${renderMathAndArabicInTextSegment(textPart)}`;
  });
}

function buildHtmlFromPlainText(text: string): string {
  if (!text) return '';
  const converted = formatAllMathToUnicode(text);
  const lines = converted.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '<p>&nbsp;</p>';
      const isImportantEquation =
        /^[A-Za-zα-ωΑ-Ω][A-Za-z0-9_]*\s*=\s*[^=]+$/.test(trimmed) &&
        /[√∛+\-−±×÷/()²³⁴⁵⁶⁷⁸⁹]/.test(trimmed);
      const rendered = wrapArabicRuns(escapeHtml(trimmed));
      if (isImportantEquation) {
        return `<p class="my-2 px-3 py-1.5 rounded-lg bg-slate-100/90 dark:bg-slate-800/80 font-medium text-slate-900 dark:text-white border-l-4 border-teal-500 font-sans tracking-wide text-sm sm:text-base">${rendered}</p>`;
      }
      return `<p>${rendered}</p>`;
    })
    .join('');
}

export const RichContentRenderer: React.FC<RichContentRendererProps> = ({
  text = '',
  richHtml,
  className = '',
  onImageClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const renderedHtml = useMemo(() => {
    if (richHtml && richHtml.trim()) {
      return sanitizeAllowedHtml(richHtml);
    }
    return buildHtmlFromPlainText(text);
  }, [text, richHtml]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !onImageClick) return;

    const handleClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && target.tagName === 'IMG') {
        const img = target as HTMLImageElement;
        if (img.src) {
          ev.stopPropagation();
          onImageClick(img.src, img.alt);
        }
      }
    };

    el.addEventListener('click', handleClick);
    return () => el.removeEventListener('click', handleClick);
  }, [onImageClick]);

  return (
    <div
      ref={containerRef}
      className={`exam-rich-content break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};

interface ImageLightboxProps {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ imageUrl, caption, onClose }) => {
  if (!imageUrl) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-w-5xl w-full max-h-[92vh] bg-white dark:bg-[#142631] rounded-2xl p-3 sm:p-4 border border-slate-700 shadow-2xl flex flex-col items-center gap-3"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center cursor-pointer shadow-md"
          title="Tutup Perbesaran"
        >
          <X className="w-5 h-5" />
        </button>
        <img
          src={imageUrl}
          alt={caption || 'Perbesaran Gambar Soal'}
          className="max-h-[80vh] w-auto max-w-full object-contain rounded-xl bg-white p-2"
        />
        {caption && (
          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium text-center px-4">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
};

export const ZoomableQuestionImage: React.FC<{
  src: string;
  caption?: string;
  onZoom: (src: string, caption?: string) => void;
  maxHeightClass?: string;
}> = ({ src, caption, onZoom, maxHeightClass = 'max-h-72' }) => {
  const [broken, setBroken] = React.useState(false);

  if (broken || !src) {
    return (
      <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs">
        Gambar gagal dimuat atau rusak. Silakan periksa kembali atau unggah ulang gambar.
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5 max-w-full">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onZoom(src, caption);
        }}
        className="group relative inline-block rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700 bg-white p-1.5 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-teal-500"
        title="Klik untuk memperbesar gambar"
      >
        <img
          src={src}
          alt={caption || 'Gambar Pendukung Soal'}
          onError={() => setBroken(true)}
          className={`${maxHeightClass} w-auto max-w-full rounded-lg object-contain mx-auto`}
        />
        <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
          <ZoomIn className="w-3 h-3" />
          Perbesar
        </span>
      </button>
      {caption && (
        <p className="text-[11px] text-slate-400 text-center max-w-md">{caption}</p>
      )}
    </div>
  );
};
