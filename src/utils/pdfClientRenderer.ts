import * as pdfjsLib from 'pdfjs-dist';

// Configure PDF.js worker via Vite-compatible module URL
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface RenderedQuestionFileResult {
  pageImages: string[];
  extractedText: string;
  pageCount: number;
}

const MAX_RENDER_PAGES = 15;
const TARGET_WIDTH_PX = 1400;

export function isImageQuestionFile(file: File): boolean {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  return (
    type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(name)
  );
}

export function isPdfQuestionFile(file: File): boolean {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  return type === 'application/pdf' || /\.pdf$/i.test(name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export async function renderQuestionFilePages(file: File): Promise<RenderedQuestionFileResult | null> {
  if (isImageQuestionFile(file)) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      pageImages: dataUrl ? [dataUrl] : [],
      extractedText: '',
      pageCount: 1,
    };
  }

  if (!isPdfQuestionFile(file)) {
    return null;
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const pageCount = pdf.numPages || 1;
  const pagesToProcess = Math.min(pageCount, MAX_RENDER_PAGES);
  const pageImages: string[] = [];
  const textParts: string[] = [];

  for (let pageNum = 1; pageNum <= pagesToProcess; pageNum++) {
    const page = await pdf.getPage(pageNum);

    // 1. Extract embedded text layer if present
    try {
      const textContent = await page.getTextContent();
      const pageLines = (textContent.items || [])
        .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageLines) {
        textParts.push(`=== HALAMAN ${pageNum} ===\n${pageLines}`);
      }
    } catch {
      // Ignore text extraction errors on scanned pages
    }

    // 2. Render page to Canvas so diagrams/photos/charts can be cropped cleanly
    const baseViewport = page.getViewport({ scale: 1 });
    const rawScale = baseViewport.width > 0 ? TARGET_WIDTH_PX / baseViewport.width : 1.8;
    const scale = Math.max(1.2, Math.min(2.2, rawScale));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const dataUrl = canvas.toDataURL('image/png');
    pageImages.push(dataUrl);
  }

  return {
    pageImages,
    extractedText: textParts.join('\n\n'),
    pageCount,
  };
}
