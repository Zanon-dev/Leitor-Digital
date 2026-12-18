export interface OpenLibraryBookItem {
  id: string;
  title: string;
  authors: string[];
  publishYear?: number;
  coverUrl?: string;
  coverLargeUrl?: string;
  pageCount?: number;
  subjects: string[];
}

interface RawSearchDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
}

function normalizeWorkId(key: string): string {
  return key.replace(/^\/works\//, '').replace(/\//g, '_');
}

async function translatePtToEn(
  query: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(query)}&langpair=pt|en`,
      { signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      responseData?: { translatedText?: string };
    };
    const translated = data.responseData?.translatedText?.trim();
    if (!translated || translated.toLowerCase() === query.toLowerCase()) {
      return null;
    }
    return translated;
  } catch {
    return null;
  }
}

async function fetchOpenLibrarySearchDocs(
  term: string,
  signal?: AbortSignal
): Promise<OpenLibraryBookItem[]> {
  const params = new URLSearchParams({
    q: term,
    limit: '20',
    fields: 'key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject',
  });

  const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Open Library error: ${res.status}`);
  }

  const data = (await res.json()) as { docs?: RawSearchDoc[] };
  const docs = Array.isArray(data.docs) ? data.docs : [];

  return docs
    .filter((d) => Boolean(d.key && d.title))
    .map((d) => ({
      id: normalizeWorkId(String(d.key)),
      title: String(d.title),
      authors:
        Array.isArray(d.author_name) && d.author_name.length > 0
          ? d.author_name
          : ['Autor desconhecido'],
      publishYear: typeof d.first_publish_year === 'number' ? d.first_publish_year : undefined,
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
      coverLargeUrl: d.cover_i
        ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`
        : undefined,
      pageCount: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : undefined,
      subjects: Array.isArray(d.subject) ? d.subject.slice(0, 6) : [],
    }));
}

export async function searchOpenLibraryBooks(
  query: string,
  signal?: AbortSignal
): Promise<OpenLibraryBookItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const [directResults, translatedQuery] = await Promise.all([
    fetchOpenLibrarySearchDocs(trimmed, signal),
    translatePtToEn(trimmed, signal),
  ]);

  if (!translatedQuery) {
    return directResults;
  }

  let translatedResults: OpenLibraryBookItem[] = [];
  try {
    translatedResults = await fetchOpenLibrarySearchDocs(translatedQuery, signal);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  const seen = new Set<string>();
  const merged: OpenLibraryBookItem[] = [];
  for (const item of [...directResults, ...translatedResults]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged.slice(0, 24);
}

export async function fetchTrendingOpenLibraryBooks(
  signal?: AbortSignal
): Promise<OpenLibraryBookItem[]> {
  const res = await fetch('https://openlibrary.org/trending/weekly.json?limit=24', {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Open Library trending error: ${res.status}`);
  }

  const data = (await res.json()) as { works?: RawSearchDoc[] };
  const works = Array.isArray(data.works) ? data.works : [];

  return works
    .filter((w) => Boolean(w.key && w.title))
    .map((w) => ({
      id: normalizeWorkId(String(w.key)),
      title: String(w.title),
      authors:
        Array.isArray(w.author_name) && w.author_name.length > 0
          ? w.author_name
          : ['Autor desconhecido'],
      publishYear: typeof w.first_publish_year === 'number' ? w.first_publish_year : undefined,
      coverUrl: w.cover_i ? `https://covers.openlibrary.org/b/id/${w.cover_i}-M.jpg` : undefined,
      coverLargeUrl: w.cover_i
        ? `https://covers.openlibrary.org/b/id/${w.cover_i}-L.jpg`
        : undefined,
      pageCount: typeof w.number_of_pages_median === 'number' ? w.number_of_pages_median : undefined,
      subjects: Array.isArray(w.subject) ? w.subject.slice(0, 6) : [],
    }));
}

export async function fetchOpenLibraryWorkDetails(
  workId: string,
  signal?: AbortSignal
): Promise<{ description?: string; subjects?: string[] }> {
  try {
    const res = await fetch(`https://openlibrary.org/works/${encodeURIComponent(workId)}.json`, {
      signal,
    });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      description?: string | { value?: string };
      subjects?: string[];
    };

    let description: string | undefined;
    if (typeof data.description === 'string') {
      description = data.description.trim();
    } else if (data.description && typeof data.description.value === 'string') {
      description = data.description.value.trim();
    }

    const subjects = Array.isArray(data.subjects) ? data.subjects.slice(0, 8) : undefined;
    return { description, subjects };
  } catch {
    return {};
  }
}
