import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { subscribeContentUpdates } from './utils/sync';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/common/UI';
import { PublicLayout } from './layouts/PublicLayout';
import { AdminLayout } from './layouts/AdminLayout';

import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { CoursesPage } from './pages/CoursesPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { LessonPage } from './pages/LessonPage';
// PLACEHOLDER: Study Materials (PDF) pages disabled while Cloudflare R2 is a placeholder
// import { MaterialsPage } from './pages/MaterialsPage';
import { ContactPage } from './pages/ContactPage';
import { NotFoundPage } from './pages/NotFoundPage';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminCoursesPage } from './pages/admin/AdminCoursesPage';
import { AdminCourseDetailPage } from './pages/admin/AdminCourseDetailPage';
import { AdminLessonsPage } from './pages/admin/AdminLessonsPage';
// PLACEHOLDER: Admin PDF materials page disabled while Cloudflare R2 is a placeholder
// import { AdminMaterialsPage } from './pages/admin/AdminMaterialsPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminPortfolioPage } from './pages/admin/AdminPortfolioPage';
// PLACEHOLDER: Admin inbox messages page hidden while SMTP email sending is disabled
// import { AdminMessagesPage } from './pages/admin/AdminMessagesPage';
import { AdminAccountPage } from './pages/admin/AdminAccountPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: true,
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    },
  },
});

export function App() {
  useEffect(() => subscribeContentUpdates(queryClient), []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/courses" element={<CoursesPage />} />
                <Route path="/courses/:slug" element={<CourseDetailPage />} />
                <Route path="/lessons/:slug" element={<LessonPage />} />
                {/* PLACEHOLDER: Re-enable when Cloudflare R2 PDF storage is configured */}
                {/* <Route path="/materials" element={<MaterialsPage />} /> */}
                <Route path="/contact" element={<ContactPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {/* Admin Login */}
              <Route path="/admin/login" element={<AdminLoginPage />} />

              {/* Protected Admin Routes */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="courses" element={<AdminCoursesPage />} />
                <Route path="courses/:id" element={<AdminCourseDetailPage />} />
                <Route path="lessons" element={<AdminLessonsPage />} />
                {/* PLACEHOLDER: Re-enable when Cloudflare R2 PDF storage is configured */}
                {/* <Route path="materials" element={<AdminMaterialsPage />} /> */}
                <Route path="categories" element={<AdminCategoriesPage />} />
                <Route path="portfolio" element={<AdminPortfolioPage />} />
                {/* PLACEHOLDER: Re-enable once SMTP email notifications are configured */}
                {/* <Route path="messages" element={<AdminMessagesPage />} /> */}
                <Route path="account" element={<AdminAccountPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
