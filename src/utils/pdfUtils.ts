import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export interface ParsedPdfMetadata {
  title: string;
  author: string;
  totalPages: number;
  coverDataUrl?: string;
}

export async function extractPdfMetadata(
  arrayBuffer: ArrayBuffer,
  fileName: string
): Promise<ParsedPdfMetadata> {
  // Clone buffer so pdf.js worker transfer doesn't detach caller's buffer
  const copy = arrayBuffer.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  const pdf = await loadingTask.promise;

  let title = fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  let author = 'Autor desconhecido';

  try {
    const meta = await pdf.getMetadata();
    const info = meta.info as Record<string, unknown> | undefined;
    if (info?.Title && typeof info.Title === 'string' && info.Title.trim().length > 1) {
      title = info.Title.trim();
    }
    if (info?.Author && typeof info.Author === 'string' && info.Author.trim().length > 0) {
      author = info.Author.trim();
    }
  } catch {
    // Fallback to filename
  }

  let coverDataUrl: string | undefined;
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const targetWidth = 320;
    const scale = targetWidth / viewport.width;
    const scaledViewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(scaledViewport.width);
    canvas.height = Math.round(scaledViewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: scaledViewport }).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
  } catch {
    // Cover is optional
  }

  const totalPages = pdf.numPages;
  await pdf.destroy();

  return {
    title,
    author,
    totalPages,
    coverDataUrl,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
