/**
 * Utility to convert LaTeX equations and math markup into clean, directly readable Unicode text.
 * Strictly enforces:
 * 1. NO '$' or '$$' symbols.
 * 2. NO raw LaTeX codes like \frac, \sqrt, \times, or ^{ }.
 * 3. Uses direct Unicode symbols:
 *    - Powers and indices: x², a³, H₂O, CO₂
 *    - Operations: × ÷ ± − ≤ ≥ ≠ ≈
 *    - Radicals & symbols: √ ∛ π θ α β Δ Σ ∠ ° ∞ →
 * 4. Simple fractions formatted as (a + b)/c with clear parentheses.
 * 5. Important standalone equations placed on dedicated lines.
 * 6. Guarantees no leftover '$' or LaTeX command tags remain.
 */

export const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  'n': 'ⁿ',
  'i': 'ⁱ',
  'x': 'ˣ',
  'y': 'ʸ',
  'a': 'ᵃ',
  'b': 'ᵇ',
  'c': 'ᶜ',
  'd': 'ᵈ',
  'e': 'ᵉ',
  'f': 'ᶠ',
  'g': 'ᵍ',
  'h': 'ʰ',
  'j': 'ʲ',
  'k': 'ᵏ',
  'l': 'ˡ',
  'm': 'ᵐ',
  'o': 'ᵒ',
  'p': 'ᵖ',
  'r': 'ʳ',
  's': 'ˢ',
  't': 'ᵗ',
  'u': 'ᵘ',
  'v': 'ᵛ',
  'w': 'ʷ',
  'z': 'ᶻ',
  'A': 'ᴬ',
  'B': 'ᴮ',
  'D': 'ᴰ',
  'E': 'ᴱ',
  'G': 'ᴳ',
  'H': 'ᴴ',
  'I': 'ᴵ',
  'J': 'ᴶ',
  'K': 'ᴷ',
  'L': 'ᴸ',
  'M': 'ᴹ',
  'N': 'ᴺ',
  'O': 'ᴼ',
  'P': 'ᴾ',
  'R': 'ᴿ',
  'T': 'ᵀ',
  'U': 'ᵁ',
  'W': 'ᵂ',
};

export const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  'a': 'ₐ',
  'e': 'ₑ',
  'h': 'ₕ',
  'i': 'ᵢ',
  'j': 'ⱼ',
  'k': 'ₖ',
  'l': 'ₗ',
  'm': 'ₘ',
  'n': 'ₙ',
  'o': 'ₒ',
  'p': 'ₚ',
  'r': 'ᵣ',
  's': 'ₛ',
  't': 'ₜ',
  'u': 'ᵤ',
  'v': 'ᵥ',
  'x': 'ₓ',
};

export function toSuperscript(str: string): string {
  let res = '';
  for (const ch of str) {
    res += SUPERSCRIPT_MAP[ch] !== undefined ? SUPERSCRIPT_MAP[ch] : ch;
  }
  return res;
}

export function toSubscript(str: string): string {
  let res = '';
  for (const ch of str) {
    res += SUBSCRIPT_MAP[ch] !== undefined ? SUBSCRIPT_MAP[ch] : ch;
  }
  return res;
}

/**
 * Extracts balanced braced content starting at the index of opening '{'.
 * Returns [contentInside, endIndexAfterClosingBrace] or null if not found.
 */
function extractBalancedBraces(str: string, startIndex: number): [string, number] | null {
  const openIdx = str.indexOf('{', startIndex);
  if (openIdx === -1) return null;
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === '{') {
      depth++;
    } else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return [str.slice(openIdx + 1, i), i + 1];
      }
    }
  }
  return null;
}

/**
 * Converts a raw LaTeX formula string (without outer $ or $$) into clean readable Unicode.
 */
export function convertFormulaToUnicode(formula: string): string {
  if (!formula || !formula.trim()) return '';

  let s = formula.trim();

  // Strip outer formatting wrappers
  s = s
    .replace(/\\displaystyle\b/g, '')
    .replace(/\\textstyle\b/g, '')
    .replace(/\\limits\b/g, '')
    .replace(/\\left\s*([(\[{|.\\])/g, '$1')
    .replace(/\\right\s*([)\]}|.\\])/g, '$1')
    .replace(/\\left\b/g, '')
    .replace(/\\right\b/g, '')
    .replace(/\\text\s*\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\s*\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\s*\{([^}]*)\}/g, '$1')
    .replace(/\\mathit\s*\{([^}]*)\}/g, '$1')
    .replace(/\\mathbb\s*\{([^}]*)\}/g, '$1')
    .replace(/\\boldsymbol\s*\{([^}]*)\}/g, '$1');

  // Chemistry \ce{...}
  s = s.replace(/\\ce\s*\{([^}]*)\}/g, (_m, chem) => {
    return chem
      // Subscript digits in chemical formulas: H2O -> H₂O, CO2 -> CO₂
      .replace(/([A-Za-z)\]])(\d+)/g, (_all: string, el: string, num: string) => `${el}${toSubscript(num)}`)
      .replace(/->/g, ' → ')
      .replace(/<-/g, ' ← ');
  });

  // Convert roots: \sqrt[n]{x} or \sqrt{x}
  while (true) {
    const sqrt3Match = s.match(/\\sqrt\s*\[3\]\s*\{/);
    if (sqrt3Match && sqrt3Match.index !== undefined) {
      const braceRes = extractBalancedBraces(s, sqrt3Match.index);
      if (braceRes) {
        const [inner, endIdx] = braceRes;
        const convertedInner = convertFormulaToUnicode(inner);
        const replacement = convertedInner.length > 1 ? `∛(${convertedInner})` : `∛${convertedInner}`;
        s = s.slice(0, sqrt3Match.index) + replacement + s.slice(endIdx);
        continue;
      }
    }

    const sqrtNMatch = s.match(/\\sqrt\s*\[([^\]]+)\]\s*\{/);
    if (sqrtNMatch && sqrtNMatch.index !== undefined) {
      const nOrder = toSuperscript(sqrtNMatch[1]);
      const braceRes = extractBalancedBraces(s, sqrtNMatch.index);
      if (braceRes) {
        const [inner, endIdx] = braceRes;
        const convertedInner = convertFormulaToUnicode(inner);
        const replacement = `${nOrder}√(${convertedInner})`;
        s = s.slice(0, sqrtNMatch.index) + replacement + s.slice(endIdx);
        continue;
      }
    }

    const sqrtMatch = s.match(/\\sqrt\s*\{/);
    if (sqrtMatch && sqrtMatch.index !== undefined) {
      const braceRes = extractBalancedBraces(s, sqrtMatch.index);
      if (braceRes) {
        const [inner, endIdx] = braceRes;
        const convertedInner = convertFormulaToUnicode(inner);
        const needsParens = /[+\-−±×÷/ ]/.test(convertedInner) && !/^\(.*\)$/.test(convertedInner);
        const replacement = needsParens ? `√(${convertedInner})` : `√${convertedInner}`;
        s = s.slice(0, sqrtMatch.index) + replacement + s.slice(endIdx);
        continue;
      }
    }
    break;
  }

  // Convert fractions: \frac{num}{den}, \dfrac{num}{den}, \tfrac{num}{den}
  while (true) {
    const fracMatch = s.match(/\\(?:frac|dfrac|tfrac)\s*\{/);
    if (fracMatch && fracMatch.index !== undefined) {
      const firstBrace = extractBalancedBraces(s, fracMatch.index);
      if (firstBrace) {
        const [numRaw, firstEnd] = firstBrace;
        const secondBrace = extractBalancedBraces(s, firstEnd);
        if (secondBrace) {
          const [denRaw, secondEnd] = secondBrace;
          const num = convertFormulaToUnicode(numRaw).trim();
          const den = convertFormulaToUnicode(denRaw).trim();

          const numNeedsParens =
            (/[+\-−±×÷/]/.test(num) && !/^\([^()]+\)$/.test(num)) || num.includes(' ');
          const denNeedsParens =
            (/[+\-−±×÷/]/.test(den) && !/^\([^()]+\)$/.test(den)) || den.includes(' ');

          const formattedNum = numNeedsParens ? `(${num})` : num;
          const formattedDen = denNeedsParens ? `(${den})` : den;

          const replacement = `${formattedNum} / ${formattedDen}`;
          s = s.slice(0, fracMatch.index) + replacement + s.slice(secondEnd);
          continue;
        }
      }
    }
    break;
  }

  // Superscripts with braces: ^{...}
  s = s.replace(/\^\{([^}]+)\}/g, (_m, inner) => {
    const convertedInner = convertFormulaToUnicode(inner);
    const superSc = toSuperscript(convertedInner);
    return superSc;
  });

  // Single character superscripts: ^2, ^n, etc.
  s = s.replace(/\^([0-9A-Za-z+−\-])/g, (_m, char) => {
    return toSuperscript(char);
  });

  // Subscripts with braces: _{...}
  s = s.replace(/_\{([^}]+)\}/g, (_m, inner) => {
    const convertedInner = convertFormulaToUnicode(inner);
    return toSubscript(convertedInner);
  });

  // Single character subscripts: _1, _n, etc.
  s = s.replace(/_([0-9A-Za-z+−\-])/g, (_m, char) => {
    return toSubscript(char);
  });

  // Common math operators & symbols
  const SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\times\b/g, '×'],
    [/\\div\b/g, '÷'],
    [/\\cdot\b/g, '·'],
    [/\\bullet\b/g, '·'],
    [/\\leq\b|\\le\b/g, '≤'],
    [/\\geq\b|\\ge\b/g, '≥'],
    [/\\neq\b|\\ne\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\equiv\b/g, '≡'],
    [/\\sim\b/g, '∼'],
    [/\\propto\b/g, '∝'],
    [/\\pi\b/g, 'π'],
    [/\\theta\b|\\vartheta\b/g, 'θ'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\sum\b/g, 'Σ'],
    [/\\Omega\b|\\ohm\b/g, 'Ω'],
    [/\\omega\b/g, 'ω'],
    [/\\lambda\b/g, 'λ'],
    [/\\mu\b/g, 'μ'],
    [/\\phi\b|\\varphi\b/g, 'φ'],
    [/\\Phi\b/g, 'Φ'],
    [/\\psi\b/g, 'ψ'],
    [/\\Psi\b/g, 'Ψ'],
    [/\\tau\b/g, 'τ'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\infty\b/g, '∞'],
    [/\\angle\b/g, '∠'],
    [/\\circ\b|\\degree\b|\^\\circ|\^\{\\circ\}/g, '°'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\Rightarrow\b/g, '⇒'],
    [/\\Leftarrow\b/g, '⇐'],
    [/\\Leftrightarrow\b/g, '⇔'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subset\b/g, '⊂'],
    [/\\subseteq\b/g, '⊆'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b/g, '∅'],
    [/\\nabla\b/g, '∇'],
    [/\\partial\b/g, '∂'],
    [/\\therefore\b/g, '∴'],
    [/\\because\b/g, '∵'],
    [/\\perp\b/g, '⊥'],
    [/\\parallel\b/g, '∥'],
    [/\\prod\b/g, 'Π'],
    [/\\int\b/g, '∫'],
  ];

  for (const [re, rep] of SYMBOL_REPLACEMENTS) {
    s = s.replace(re, rep);
  }

  // Convert minus signs in math: -b -> −b, a - b -> a − b
  // Replace ASCII '-' with Unicode minus '−' if it is acting as a minus sign or negative
  s = s
    .replace(/(^|[(=±×÷/ ])\s*-\s*([0-9A-Za-z(√∛])/g, '$1−$2')
    .replace(/([0-9A-Za-z²³⁴⁵⁶⁷⁸⁹ⁿ⁾)a-z])\s*-\s*([0-9A-Za-z(√∛])/g, '$1 − $2');

  // Spaces and cleanups
  s = s
    .replace(/\\quad\b/g, '  ')
    .replace(/\\qquad\b/g, '   ')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\[a-zA-Z]+/g, '') // remove any unhandled leftover latex tags
    .replace(/[{}]/g, '')        // remove isolated braces
    .replace(/\s+/g, ' ')        // collapse spaces
    .trim();

  return s;
}

/**
 * Main function: Takes full text and cleans all math expressions, delimiters, and formulas
 * into directly readable Unicode text without '$' or '$$' or raw LaTeX.
 * Also places important standalone equations on dedicated lines.
 */
export function formatAllMathToUnicode(text: string): string {
  if (!text) return '';

  let out = text;

  // 1. Convert block math: $$...$$ or \[...\]
  out = out.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_m, b1, b2) => {
    const rawFormula = b1 !== undefined ? b1 : b2;
    const converted = convertFormulaToUnicode(rawFormula);
    return `\n${converted}\n`;
  });

  // 2. Convert inline math: $...$ or \(...\)
  out = out.replace(/(?<!\\)\$([^\$\n]+?)(?<!\\)\$|\\\(([\s\S]+?)\\\)/g, (_m, i1, i2) => {
    const rawFormula = i1 !== undefined ? i1 : i2;
    return convertFormulaToUnicode(rawFormula);
  });

  // 3. Convert any standalone LaTeX commands that were not wrapped in $ (e.g. \frac{...}{...}, \sqrt{...})
  out = convertFormulaToUnicode(out);

  // 4. Final safety check: ensure absolutely no '$' or leftover raw markers remain
  out = out.replace(/(?<!\\)\$/g, '');

  return out;
}
