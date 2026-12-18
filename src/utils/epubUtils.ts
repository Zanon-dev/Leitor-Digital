import ePub from 'epubjs';
import type { ParsedPdfMetadata } from './pdfUtils';

async function blobUrlToCompressedJpeg(blobUrl: string): Promise<string | undefined> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load EPUB cover'));
      img.src = blobUrl;
    });
    const targetWidth = 320;
    const scale = targetWidth / Math.max(1, img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return undefined;
  }
}

export async function extractEpubMetadata(
  arrayBuffer: ArrayBuffer,
  fileName: string
): Promise<ParsedPdfMetadata> {
  const copy = arrayBuffer.slice(0);
  const epubBook = ePub(copy);

  let title = fileName.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ').trim();
  let author = 'Autor desconhecido';
  let coverDataUrl: string | undefined;

  try {
    await epubBook.ready;
    const meta = await epubBook.loaded.metadata;
    if (meta?.title && meta.title.trim().length > 0) {
      title = meta.title.trim();
    }
    if (meta?.creator && meta.creator.trim().length > 0) {
      author = meta.creator.trim();
    }

    const coverUrl = await epubBook.coverUrl();
    if (coverUrl) {
      coverDataUrl = await blobUrlToCompressedJpeg(coverUrl);
      if (coverUrl.startsWith('blob:')) {
        URL.revokeObjectURL(coverUrl);
      }
    }
  } catch {
    // Fallback to filename
  } finally {
    try {
      epubBook.destroy();
    } catch {
      // Ignore destroy errors
    }
  }

  return {
    title,
    author,
    totalPages: 100,
    coverDataUrl,
  };
}
