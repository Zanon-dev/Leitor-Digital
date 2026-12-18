-- =============================================================================
-- Fólio — Schema do Banco de Dados no Supabase (PostgreSQL + RLS + Storage)
-- Execute este script no SQL Editor do seu projeto Supabase.
-- =============================================================================

-- 1. Pastas (Folders)
create table if not exists public.folders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default 'amber',
  created_at bigint not null
);

alter table public.folders enable row level security;

create policy "Users manage own folders"
  on public.folders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. Livros (Books)
create table if not exists public.books (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default '',
  file_name text not null,
  file_size bigint not null default 0,
  total_pages integer not null default 1,
  current_page integer not null default 1,
  cover_data_url text,
  folder_id uuid references public.folders(id) on delete set null,
  tags text[] not null default '{}',
  storage_path text,
  format text not null default 'pdf',
  epub_cfi text,
  pdf_in_cloud boolean not null default false,
  added_at bigint not null,
  last_opened_at bigint not null,
  finished_at bigint
);

alter table public.books
  add column if not exists pdf_in_cloud boolean not null default false;
alter table public.books
  add column if not exists format text not null default 'pdf';
alter table public.books
  add column if not exists epub_cfi text;

create index if not exists books_user_last_opened_idx on public.books (user_id, last_opened_at desc);

alter table public.books enable row level security;

create policy "Users manage own books"
  on public.books for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Grifos (Highlights)
create table if not exists public.highlights (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null,
  color text not null default 'yellow',
  text text not null,
  rects jsonb not null default '[]'::jsonb,
  cfi_range text,
  note text,
  created_at bigint not null
);

alter table public.highlights
  add column if not exists cfi_range text;

create index if not exists highlights_user_book_idx on public.highlights (user_id, book_id);

alter table public.highlights enable row level security;

create policy "Users manage own highlights"
  on public.highlights for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Blocos de Anotações na Página (Page Notes)
create table if not exists public.page_notes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null,
  x double precision not null,
  y double precision not null,
  width double precision not null,
  height double precision not null,
  title text not null default '',
  content text not null default '',
  color text not null default 'amber',
  minimized boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists page_notes_user_book_idx on public.page_notes (user_id, book_id);

alter table public.page_notes enable row level security;

create policy "Users manage own page_notes"
  on public.page_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Desenhos / Marca-texto livre (Ink Strokes)
create table if not exists public.ink_strokes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null,
  tool text not null,
  color text not null,
  width double precision not null,
  points jsonb not null default '[]'::jsonb,
  created_at bigint not null
);

create index if not exists ink_strokes_user_book_idx on public.ink_strokes (user_id, book_id);

alter table public.ink_strokes enable row level security;

create policy "Users manage own ink_strokes"
  on public.ink_strokes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Fichamentos de Citações (Quote Cards)
create table if not exists public.quote_cards (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  page_number integer not null,
  title text,
  quote text not null,
  commentary text not null default '',
  category text not null default 'conceito',
  tags text[] not null default '{}',
  highlight_id uuid references public.highlights(id) on delete set null,
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists quote_cards_user_book_idx on public.quote_cards (user_id, book_id);

alter table public.quote_cards enable row level security;

create policy "Users manage own quote_cards"
  on public.quote_cards for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Metas de Leitura (Reading Goals)
create table if not exists public.reading_goals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  daily_pages_enabled boolean not null default true,
  daily_pages_target integer not null default 20,
  daily_minutes_enabled boolean not null default true,
  daily_minutes_target integer not null default 30,
  yearly_books_enabled boolean not null default true,
  yearly_books_target integer not null default 12,
  updated_at bigint not null default 0
);

alter table public.reading_goals enable row level security;

create policy "Users manage own reading_goals"
  on public.reading_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Registro Diário de Leitura (Daily Reading Logs)
create table if not exists public.daily_reading_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  pages_read integer not null default 0,
  seconds_read integer not null default 0,
  book_ids text[] not null default '{}',
  updated_at bigint not null,
  primary key (user_id, date)
);

alter table public.daily_reading_logs enable row level security;

create policy "Users manage own daily_reading_logs"
  on public.daily_reading_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8b. Catálogo / Diário estilo Letterboxd (Catalog Entries)
create table if not exists public.catalog_entries (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  authors text[] not null default '{}',
  publish_year integer,
  cover_url text,
  description text,
  subjects text[] not null default '{}',
  page_count integer,
  status text not null default 'none',
  rating double precision not null default 0,
  review text not null default '',
  read_at bigint,
  notes jsonb not null default '[]'::jsonb,
  highlights jsonb not null default '[]'::jsonb,
  updated_at bigint not null,
  primary key (user_id, id)
);

alter table public.catalog_entries enable row level security;

create policy "Users manage own catalog_entries"
  on public.catalog_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 9. Bucket de Storage para arquivos PDF dos livros (privado por usuário, máx 5 PDFs e 25 MB/arquivo)
insert into storage.buckets (id, name, public)
values ('book-files', 'book-files', false)
on conflict (id) do nothing;

drop policy if exists "Users manage own book PDFs" on storage.objects;

create policy "Users read own book PDFs"
  on storage.objects for select
  using (bucket_id = 'book-files' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users upload own book PDFs within free quota"
  on storage.objects for insert
  with check (
    bucket_id = 'book-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and coalesce((metadata->>'size')::bigint, 0) <= 26214400
    and (
      select count(*)
      from storage.objects o
      where o.bucket_id = 'book-files'
        and (storage.foldername(o.name))[1] = auth.uid()::text
    ) < 5
  );

create policy "Users update own book PDFs within size limit"
  on storage.objects for update
  using (bucket_id = 'book-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (
    bucket_id = 'book-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    and coalesce((metadata->>'size')::bigint, 0) <= 26214400
  );

create policy "Users delete own book PDFs"
  on storage.objects for delete
  using (bucket_id = 'book-files' and (storage.foldername(name))[1] = auth.uid()::text);
