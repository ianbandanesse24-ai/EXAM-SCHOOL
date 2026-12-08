// Converts Office MathML (OMML: <m:oMath> / <m:oMathPara>) nodes from fast-xml-parser (preserveOrder: true)
// into clean LaTeX suitable for KaTeX + mhchem rendering.

type OrderedNode = Record<string, any>;

const SYMBOL_MAP: Record<string, string> = {
  "α": "\\alpha ",
  "β": "\\beta ",
  "γ": "\\gamma ",
  "δ": "\\delta ",
  "ε": "\\varepsilon ",
  "ϵ": "\\epsilon ",
  "ζ": "\\zeta ",
  "η": "\\eta ",
  "θ": "\\theta ",
  "ϑ": "\\vartheta ",
  "ι": "\\iota ",
  "κ": "\\kappa ",
  "λ": "\\lambda ",
  "μ": "\\mu ",
  "ν": "\\nu ",
  "ξ": "\\xi ",
  "π": "\\pi ",
  "ϖ": "\\varpi ",
  "ρ": "\\rho ",
  "ϱ": "\\varrho ",
  "σ": "\\sigma ",
  "ς": "\\varsigma ",
  "τ": "\\tau ",
  "υ": "\\upsilon ",
  "φ": "\\phi ",
  "ϕ": "\\varphi ",
  "χ": "\\chi ",
  "ψ": "\\psi ",
  "ω": "\\omega ",
  "Δ": "\\Delta ",
  "Σ": "\\Sigma ",
  "Π": "\\Pi ",
  "Ω": "\\Omega ",
  "Θ": "\\Theta ",
  "Λ": "\\Lambda ",
  "Φ": "\\Phi ",
  "Ψ": "\\Psi ",
  "Γ": "\\Gamma ",
  "Ξ": "\\Xi ",
  "≤": "\\le ",
  "≥": "\\ge ",
  "≠": "\\ne ",
  "≈": "\\approx ",
  "≡": "\\equiv ",
  "≅": "\\cong ",
  "∼": "\\sim ",
  "∝": "\\propto ",
  "±": "\\pm ",
  "∓": "\\mp ",
  "×": "\\times ",
  "÷": "\\div ",
  "·": "\\cdot ",
  "∙": "\\cdot ",
  "∗": "\\ast ",
  "∘": "\\circ ",
  "∞": "\\infty ",
  "→": "\\rightarrow ",
  "←": "\\leftarrow ",
  "↔": "\\leftrightarrow ",
  "⇒": "\\Rightarrow ",
  "⇐": "\\Leftarrow ",
  "⇔": "\\Leftrightarrow ",
  "↦": "\\mapsto ",
  "↑": "\\uparrow ",
  "↓": "\\downarrow ",
  "⇌": "\\rightleftharpoons ",
  "∑": "\\sum ",
  "∏": "\\prod ",
  "∫": "\\int ",
  "∬": "\\iint ",
  "∭": "\\iiint ",
  "∮": "\\oint ",
  "∂": "\\partial ",
  "∇": "\\nabla ",
  "√": "\\sqrt{}",
  "∈": "\\in ",
  "∉": "\\notin ",
  "∋": "\\ni ",
  "⊂": "\\subset ",
  "⊃": "\\supset ",
  "⊆": "\\subseteq ",
  "⊇": "\\supseteq ",
  "⊄": "\\not\\subset ",
  "∅": "\\emptyset ",
  "∪": "\\cup ",
  "∩": "\\cap ",
  "∀": "\\forall ",
  "∃": "\\exists ",
  "∄": "\\nexists ",
  "∧": "\\land ",
  "∨": "\\lor ",
  "¬": "\\neg ",
  "⊕": "\\oplus ",
  "⊗": "\\otimes ",
  "∠": "\\angle ",
  "⊥": "\\perp ",
  "∥": "\\parallel ",
  "△": "\\triangle ",
  "∣": "\\mid ",
  "∤": "\\nmid ",
  "∴": "\\therefore ",
  "∵": "\\because ",
  "°": "^\\circ ",
  "′": "'",
  "″": "''",
  "…": "\\dots ",
  "⋯": "\\cdots ",
  "⋮": "\\vdots ",
  "⋱": "\\ddots ",
  "ℕ": "\\mathbb{N}",
  "ℤ": "\\mathbb{Z}",
  "ℚ": "\\mathbb{Q}",
  "ℝ": "\\mathbb{R}",
  "ℂ": "\\mathbb{C}",
  "ℏ": "\\hbar ",
  "ℓ": "\\ell ",
  "−": "-",
  "–": "-",
};

const SUPERSCRIPT_CHAR_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
  "⁼": "=",
  "⁽": "(",
  "⁾": ")",
  "ⁿ": "n",
  "ⁱ": "i",
};

const SUBSCRIPT_CHAR_MAP: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
  "₌": "=",
  "₍": "(",
  "₎": ")",
};

function getTagName(node: OrderedNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ":@" && key !== "#text") return key;
  }
  return null;
}

function getChildren(node: OrderedNode, tag: string): OrderedNode[] {
  const val = node[tag];
  return Array.isArray(val) ? val : [];
}

function findChild(children: OrderedNode[], tagName: string): OrderedNode | undefined {
  return children.find((c) => Object.prototype.hasOwnProperty.call(c, tagName));
}

function findAllChildren(children: OrderedNode[], tagName: string): OrderedNode[] {
  return children.filter((c) => Object.prototype.hasOwnProperty.call(c, tagName));
}

function getPropVal(propsNode: OrderedNode | undefined, propsTag: string, childTag: string, attrKey = "@_m:val"): string {
  if (!propsNode) return "";
  const children = getChildren(propsNode, propsTag);
  const child = findChild(children, childTag);
  if (!child) return "";
  const attrs = child[":@"] || {};
  return String(attrs[attrKey] || attrs["@_val"] || "").trim();
}

function mapMathText(raw: string): string {
  let out = "";
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (SUPERSCRIPT_CHAR_MAP[ch]) {
      let sup = "";
      while (i < raw.length && SUPERSCRIPT_CHAR_MAP[raw[i]]) {
        sup += SUPERSCRIPT_CHAR_MAP[raw[i]];
        i++;
      }
      out += `^{${sup}}`;
      continue;
    }
    if (SUBSCRIPT_CHAR_MAP[ch]) {
      let sub = "";
      while (i < raw.length && SUBSCRIPT_CHAR_MAP[raw[i]]) {
        sub += SUBSCRIPT_CHAR_MAP[raw[i]];
        i++;
      }
      out += `_{${sub}}`;
      continue;
    }
    if (SYMBOL_MAP[ch]) {
      out += SYMBOL_MAP[ch];
    } else if (ch === "%") {
      out += "\\%";
    } else if (ch === "&") {
      out += "\\&";
    } else {
      out += ch;
    }
    i++;
  }
  return out;
}

function collectPlainText(nodes: OrderedNode[]): string {
  let buf = "";
  for (const n of nodes) {
    if (typeof n["#text"] === "string" || typeof n["#text"] === "number") {
      buf += String(n["#text"]);
      continue;
    }
    const tag = getTagName(n);
    if (!tag) continue;
    buf += collectPlainText(getChildren(n, tag));
  }
  return buf;
}

function wrapGroup(s: string): string {
  const t = s.trim();
  if (!t) return "{}";
  return `{${t}}`;
}

function convertNodes(nodes: OrderedNode[]): string {
  return nodes.map(convertNode).join("");
}

function convertNode(node: OrderedNode): string {
  if (typeof node["#text"] === "string" || typeof node["#text"] === "number") {
    return mapMathText(String(node["#text"]));
  }
  const tag = getTagName(node);
  if (!tag) return "";
  const children = getChildren(node, tag);

  switch (tag) {
    case "m:oMathPara": {
      const maths = findAllChildren(children, "m:oMath");
      if (maths.length > 0) {
        return maths.map((m) => convertNode(m)).join(" \\\\ ");
      }
      return convertNodes(children);
    }

    case "m:oMath":
    case "m:e":
    case "m:num":
    case "m:den":
    case "m:sup":
    case "m:sub":
    case "m:deg":
    case "m:lim":
    case "m:fName":
    case "m:mr":
    case "m:box":
    case "m:borderBox":
      return convertNodes(children);

    case "m:r": {
      const tNodes = findAllChildren(children, "m:t");
      const wtNodes = findAllChildren(children, "w:t");
      if (tNodes.length > 0 || wtNodes.length > 0) {
        const text = [...tNodes, ...wtNodes].map((tn) => collectPlainText([tn])).join("");
        const rPr = findChild(children, "m:rPr");
        const sty = getPropVal(rPr, "m:rPr", "m:sty");
        const scr = getPropVal(rPr, "m:rPr", "m:scr");
        const mapped = mapMathText(text);
        if (scr === "double-struck" && /^[A-Za-z]+$/.test(text.trim())) {
          return `\\mathbb{${text.trim()}}`;
        }
        if (scr === "script" && /^[A-Za-z]+$/.test(text.trim())) {
          return `\\mathcal{${text.trim()}}`;
        }
        if (scr === "fraktur" && /^[A-Za-z]+$/.test(text.trim())) {
          return `\\mathfrak{${text.trim()}}`;
        }
        if (sty === "p" && /^[A-Za-z0-9\s]+$/.test(text) && text.length > 1) {
          return `\\text{${text}}`;
        }
        return mapped;
      }
      return convertNodes(children);
    }

    case "m:t":
    case "w:t":
      return mapMathText(collectPlainText(children));

    case "m:f": {
      const fPr = findChild(children, "m:fPr");
      const fType = getPropVal(fPr, "m:fPr", "m:type");
      const num = convertNodes(getChildren(findChild(children, "m:num") || {}, "m:num")).trim();
      const den = convertNodes(getChildren(findChild(children, "m:den") || {}, "m:den")).trim();
      if (fType === "lin") {
        return `${num}/${den}`;
      }
      if (fType === "noBar") {
        return `\\binom{${num}}{${den}}`;
      }
      return `\\frac{${num}}{${den}}`;
    }

    case "m:rad": {
      const radPr = findChild(children, "m:radPr");
      const degHide = getPropVal(radPr, "m:radPr", "m:degHide").toLowerCase();
      const degNode = findChild(children, "m:deg");
      const deg = degNode ? convertNodes(getChildren(degNode, "m:deg")).trim() : "";
      const eNode = findChild(children, "m:e");
      const body = eNode ? convertNodes(getChildren(eNode, "m:e")).trim() : "";
      const hideDegree = degHide === "1" || degHide === "on" || degHide === "true";
      return deg && !hideDegree ? `\\sqrt[${deg}]{${body}}` : `\\sqrt{${body}}`;
    }

    case "m:sSup": {
      const base = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const sup = convertNodes(getChildren(findChild(children, "m:sup") || {}, "m:sup")).trim();
      return `${base || "{}"}^{${sup}}`;
    }

    case "m:sSub": {
      const base = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const sub = convertNodes(getChildren(findChild(children, "m:sub") || {}, "m:sub")).trim();
      return `${base || "{}"}_{${sub}}`;
    }

    case "m:sSubSup": {
      const base = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const sub = convertNodes(getChildren(findChild(children, "m:sub") || {}, "m:sub")).trim();
      const sup = convertNodes(getChildren(findChild(children, "m:sup") || {}, "m:sup")).trim();
      return `${base || "{}"}_{${sub}}^{${sup}}`;
    }

    case "m:sPre": {
      const base = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const sub = convertNodes(getChildren(findChild(children, "m:sub") || {}, "m:sub")).trim();
      const sup = convertNodes(getChildren(findChild(children, "m:sup") || {}, "m:sup")).trim();
      return `{}_{${sub}}^{${sup}}${base}`;
    }

    case "m:nary": {
      const naryPr = findChild(children, "m:naryPr");
      const chr = getPropVal(naryPr, "m:naryPr", "m:chr") || "∫";
      const opMap: Record<string, string> = {
        "∑": "\\sum",
        "∏": "\\prod",
        "∫": "\\int",
        "∬": "\\iint",
        "∭": "\\iiint",
        "∮": "\\oint",
        "⋃": "\\bigcup",
        "⋂": "\\bigcap",
      };
      const op = opMap[chr] || "\\int";
      const sub = convertNodes(getChildren(findChild(children, "m:sub") || {}, "m:sub")).trim();
      const sup = convertNodes(getChildren(findChild(children, "m:sup") || {}, "m:sup")).trim();
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      return `${op}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""} ${e}`;
    }

    case "m:d": {
      const dPr = findChild(children, "m:dPr");
      const begChr = getPropVal(dPr, "m:dPr", "m:begChr") || "(";
      const endChr = getPropVal(dPr, "m:dPr", "m:endChr") || ")";
      const sepChr = getPropVal(dPr, "m:dPr", "m:sepChr") || "|";
      const mapDelim = (ch: string, isLeft: boolean) => {
        if (!ch) return isLeft ? "\\left(" : "\\right)";
        if (ch === "{" || ch === "}") return isLeft ? "\\left\\{" : "\\right\\}";
        if (ch === "⟨") return isLeft ? "\\left\\langle " : "\\right\\rangle ";
        if (ch === "⟩") return "\\right\\rangle ";
        if (ch === "‖") return isLeft ? "\\left\\| " : "\\right\\| ";
        return `${isLeft ? "\\left" : "\\right"}${ch}`;
      };
      const es = findAllChildren(children, "m:e").map((e) => convertNode(e).trim());
      return `${mapDelim(begChr, true)}${es.join(` ${sepChr} `)}${mapDelim(endChr, false)}`;
    }

    case "m:func": {
      const fName = convertNodes(getChildren(findChild(children, "m:fName") || {}, "m:fName")).trim();
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const knownFuncMatch = fName.match(/^\\?(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|lim|exp|det|max|min)((?:_\{[^}]*\})?)$/i);
      const fnLatex = knownFuncMatch
        ? `\\${knownFuncMatch[1].toLowerCase()}${knownFuncMatch[2] || ""}`
        : fName;
      return `${fnLatex} ${wrapGroup(e)}`;
    }

    case "m:groupChr": {
      const gcPr = findChild(children, "m:groupChrPr");
      const chr = getPropVal(gcPr, "m:groupChrPr", "m:chr");
      const pos = getPropVal(gcPr, "m:groupChrPr", "m:pos").toLowerCase();
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      if (chr === "︷" || chr === "⏞" || pos === "top") {
        return `\\overbrace{${e}}`;
      }
      return `\\underbrace{${e}}`;
    }

    case "m:phant": {
      const phantPr = findChild(children, "m:phantPr");
      const show = getPropVal(phantPr, "m:phantPr", "m:show").toLowerCase();
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      if (show === "0" || show === "false") {
        return `\\phantom{${e}}`;
      }
      return e;
    }

    case "m:limLow": {
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const lim = convertNodes(getChildren(findChild(children, "m:lim") || {}, "m:lim")).trim();
      if (/^lim$/i.test(e) || /^\\lim$/.test(e)) {
        return `\\lim_{${lim}}`;
      }
      return `\\underset{${lim}}{${e}}`;
    }

    case "m:limUpp": {
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      const lim = convertNodes(getChildren(findChild(children, "m:lim") || {}, "m:lim")).trim();
      return `\\overset{${lim}}{${e}}`;
    }

    case "m:acc": {
      const accPr = findChild(children, "m:accPr");
      const chr = getPropVal(accPr, "m:accPr", "m:chr");
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      if (chr === "⃗" || chr === "→") return `\\vec{${e}}`;
      if (chr === "̃" || chr === "~") return `\\tilde{${e}}`;
      if (chr === "̄" || chr === "¯") return `\\bar{${e}}`;
      if (chr === "̇" || chr === ".") return `\\dot{${e}}`;
      return `\\hat{${e}}`;
    }

    case "m:bar": {
      const barPr = findChild(children, "m:barPr");
      const pos = getPropVal(barPr, "m:barPr", "m:pos");
      const e = convertNodes(getChildren(findChild(children, "m:e") || {}, "m:e")).trim();
      return pos === "bot" ? `\\underline{${e}}` : `\\overline{${e}}`;
    }

    case "m:m": {
      const rows = findAllChildren(children, "m:mr").map((mr) =>
        findAllChildren(getChildren(mr, "m:mr"), "m:e")
          .map((cell) => convertNode(cell).trim())
          .join(" & ")
      );
      return `\\begin{pmatrix} ${rows.join(" \\\\ ")} \\end{pmatrix}`;
    }

    case "m:eqArr": {
      const eqs = findAllChildren(children, "m:e").map((e) => convertNode(e).trim());
      if (eqs.length <= 1) return eqs[0] || "";
      return `\\begin{aligned} ${eqs.join(" \\\\ ")} \\end{aligned}`;
    }

    default:
      return convertNodes(children);
  }
}

export function ommlNodeToLatex(node: OrderedNode, isBlock = false): string {
  const latex = convertNode(node).replace(/\s+/g, " ").trim();
  if (!latex) return "";
  return isBlock ? `$$${latex}$$` : `$${latex}$`;
}
