import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Search } from 'lucide-react';
import { MaterialCard } from '../components/materials/MaterialCard';
import { EmptyState, ErrorState, LoadingSpinner, Pagination } from '../components/common/UI';
import { getErrorMessage } from '../services/api';
import { categoriesApi, materialsApi } from '../services/queries';

export function MaterialsPage() {
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'public'],
    queryFn: categoriesApi.listPublic,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['materials', 'public', { page, submittedSearch, category }],
    queryFn: () =>
      materialsApi.listPublic({
        page,
        limit: 10,
        search: submittedSearch || undefined,
        category: category || undefined,
      }),
  });

  const handleSearch = (e) => {
    e.preventDefault();
    setSubmittedSearch(search.trim());
    setPage(1);
  };

  const materials = data?.data || [];

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">Study Materials</h1>
        <p className="mt-2 text-slate-600">
          View or download published PDF lecture notes, reference sheets, and guides.
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="mb-8 grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs"
      >
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PDFs and notes..."
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:border-accent-600 outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            aria-label="Filter materials by category"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-accent-600 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full rounded-xl bg-navy-900 text-white py-2 px-4 text-sm font-semibold hover:bg-navy-800 cursor-pointer"
          >
            Search
          </button>
        </div>
      </form>

      {isLoading ? (
        <LoadingSpinner label="Loading study materials..." />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No study materials found"
          description="Try a different keyword or category filter."
        />
      ) : (
        <>
          <div className="space-y-3">
            {materials.map((m) => (
              <MaterialCard key={m.id} material={m} />
            ))}
          </div>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
