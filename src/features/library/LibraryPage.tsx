import { useRef, useState } from 'react';
import {
  BookOpen,
  BookText,
  FilePlus,
  FileText,
  Library,
  Trash2,
} from 'lucide-react';
import { CollapseBody, CollapseToggle, Collapsible } from '../../components/ui/Collapsible';
import { EmptyState } from '../../components/ui/EmptyState';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  type Book,
  type BookCategory,
  type BookStatus,
  useLibraryStore,
} from './libraryStore';
import { TourButton } from '../tour/TourButton';
import { usePageTour } from '../tour/usePageTour';

const ACCEPTED = '.pdf,.txt,.epub,.doc,.docx';
const CATEGORY_LABELS: Record<BookCategory, string> = {
  REPERTORY: 'Repertory',
  MATERIA_MEDICA: 'Materia Medica',
  OTHER: 'Other',
};

const STATUS_STYLES: Record<BookStatus, string> = {
  LOCAL: 'bg-slate-100 text-slate-600',
  QUEUED: 'bg-slate-100 text-slate-600',
  INGESTING: 'bg-blue-100 text-blue-700',
  INDEXED: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
};

const STATUS_LABELS: Record<BookStatus, string> = {
  LOCAL: 'Listed only',
  QUEUED: 'Queued',
  INGESTING: 'Ingesting…',
  INDEXED: 'Indexed',
  FAILED: 'Failed',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function guessCategory(fileName: string): BookCategory {
  const n = fileName.toLowerCase();
  if (n.includes('repert') || n.includes('kent') || n.includes('synthesis')) {
    return 'REPERTORY';
  }
  if (n.includes('materia') || n.includes('boericke') || n.includes('allen')) {
    return 'MATERIA_MEDICA';
  }
  return 'OTHER';
}

/** `first`: the row the page tour points at. */
function BookRow({ book, first }: { book: Book; first: boolean }) {
  const { removeBook, updateBook } = useLibraryStore();
  const Icon = book.category === 'REPERTORY' ? BookText : BookOpen;
  const [confirming, setConfirming] = useState(false);

  return (
    <div
      data-tour={first ? 'library-book' : undefined}
      className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="h-5 w-5" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-slate-800">{book.title}</div>
        <div className="truncate text-xs text-ink/70">
          {book.author ? `${book.author} · ` : ''}
          {book.fileName} · {formatSize(book.sizeBytes)}
        </div>
      </div>

      <select
        value={book.category}
        onChange={(e) => updateBook(book.id, { category: e.target.value as BookCategory })}
        className="hidden rounded-md border border-slate-200 bg-surface px-2 py-1 text-xs text-slate-600 sm:block"
        aria-label="Category"
      >
        {(Object.keys(CATEGORY_LABELS) as BookCategory[]).map((c) => (
          <option key={c} value={c}>
            {CATEGORY_LABELS[c]}
          </option>
        ))}
      </select>

      <span
        className={`shrink-0 rounded-full px-3 py-1 text-2xs font-medium ${STATUS_STYLES[book.status]}`}
      >
        {STATUS_LABELS[book.status]}
      </span>

      <button
        type="button"
        onClick={() => setConfirming(true)}
        data-tour={first ? 'library-remove' : undefined}
        className="tap shrink-0 rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
        aria-label={`Remove ${book.title}`}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>

      <ConfirmDialog
        open={confirming}
        destructive
        title={`Remove “${book.title}”?`}
        message="It comes off this list. The file on your device isn’t affected."
        confirmLabel="Remove"
        onConfirm={() => {
          setConfirming(false);
          removeBook(book.id);
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

export default function LibraryPage() {
  const { books, addBook } = useLibraryStore();
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  usePageTour('library');

  function ingest(files: FileList | null) {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const title = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      addBook({
        title: title || file.name,
        author: '',
        category: guessCategory(file.name),
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      });
    });
  }

  return (
    <div className="mx-auto max-w-4xl p-6 md:p-8">
      <header className="mb-6 flex items-center gap-3">
        <Library className="mt-1 h-6 w-6 shrink-0 self-start text-brand-600" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-slate-800">Library</h1>
          <p className="text-sm text-ink/70">
            Keep a list of your own repertory and materia medica files, on this device.
          </p>
        </div>
        <TourButton tour="library" />
      </header>

      {/* Dropzone */}
      <label
        data-tour="library-upload"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          ingest(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 has-[:focus-visible]:ring-offset-2 ${
          dragging
            ? 'border-brand-500 bg-brand-50'
            : 'border-slate-300 bg-surface hover:border-brand-400 hover:bg-slate-50'
        }`}
      >
        <FilePlus className="h-10 w-10 text-brand-500" aria-hidden />
        <span className="mt-3 block text-sm font-medium text-slate-700">
          Drag &amp; drop book files here, or click to choose
        </span>
        <span className="mt-1 block text-xs text-ink/70">PDF, EPUB, TXT or Word · add several at once</span>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED}
          multiple
          className="sr-only"
          onChange={(e) => {
            ingest(e.target.files);
            e.target.value = '';
          }}
        />
      </label>

      {/* What gets saved */}
      <div
        data-tour="library-about"
        className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-ink/70"
      >
        <FileText className="mt-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <span>
          Only each file’s name, type and size are saved, in this browser. The file
          itself isn’t copied or read, so its rubrics don’t appear in the app.
        </span>
      </div>

      {/* Catalogue */}
      <Collapsible as="section" className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 data-tour="library-catalogue" className="text-sm font-semibold text-slate-700">
            <CollapseToggle>Catalogue</CollapseToggle>{' '}
            <span className="ml-1 rounded-full bg-slate-100 px-2 py-1 text-xs text-ink/70">
              {books.length}
            </span>
          </h2>
        </div>

        <CollapseBody>
          {books.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Library}
                title="No books yet"
                description="Add a book file to list it here. Only its name, type and size are kept."
                action={
                  <button className="btn-primary" onClick={() => inputRef.current?.click()}>
                    <FilePlus className="h-4 w-4" aria-hidden /> Add a book
                  </button>
                }
              />
            </div>
          ) : (
            <div className="card overflow-hidden">
              {books.map((book, i) => (
                <BookRow key={book.id} book={book} first={i === 0} />
              ))}
            </div>
          )}
        </CollapseBody>
      </Collapsible>
    </div>
  );
}
