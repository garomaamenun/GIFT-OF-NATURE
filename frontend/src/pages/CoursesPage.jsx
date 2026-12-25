import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Search } from 'lucide-react';
import { CourseCard } from '../components/courses/CourseCard';
import { EmptyState, ErrorState, Pagination, SkeletonCard } from '../components/common/UI';
import { getErrorMessage } from '../services/api';
import { categoriesApi, coursesApi } from '../services/queries';

export function CoursesPage() {
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'public'],
    queryFn: categoriesApi.listPublic,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['courses', 'public', { page, submittedSearch, category }],
    queryFn: () =>
      coursesApi.listPublic({
        page,
        limit: 9,
        search: submittedSearch || undefined,
        category: category || undefined,
      }),
  });

  const handleSearch = (e) => {
    e.preventDefault();
    setSubmittedSearch(search.trim());
    setPage(1);
  };

  const courses = data?.data || [];
  const meta = data?.meta;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">Publication Catalog</h1>
        <p className="mt-2 text-slate-600 max-w-2xl">
          Browse structured publications organized by subject, sections, and video stories.
        </p>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearch}
        className="mb-8 grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs"
      >
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const value = e.target.value;
              setSearch(value);
              if (!value.trim() && submittedSearch) {
                setSubmittedSearch('');
                setPage(1);
              }
            }}
            placeholder="Search by publication name..."
            aria-label="Search by publication name"
            className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2 text-sm focus:border-accent-600 focus:ring-2 focus:ring-accent-100 outline-none"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:border-accent-600 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full rounded-xl bg-navy-900 text-white py-2 px-4 text-sm font-semibold hover:bg-navy-800 transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </form>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No matching publications found"
          description="Try clearing your search or selecting a different category."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
