import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { AdminLayout } from '../layouts/AdminLayout';

import { AdminLoginPage } from '../pages/admin/AdminLoginPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminCoursesPage } from '../pages/admin/AdminCoursesPage';
import { AdminCourseDetailPage } from '../pages/admin/AdminCourseDetailPage';
import { AdminLessonsPage } from '../pages/admin/AdminLessonsPage';
// PLACEHOLDER: Admin PDF materials page disabled while Cloudflare R2 is a placeholder
// import { AdminMaterialsPage } from '../pages/admin/AdminMaterialsPage';
import { AdminCategoriesPage } from '../pages/admin/AdminCategoriesPage';
import { AdminPortfolioPage } from '../pages/admin/AdminPortfolioPage';
// PLACEHOLDER: Admin inbox messages page hidden while SMTP email sending is disabled
// import { AdminMessagesPage } from '../pages/admin/AdminMessagesPage';
import { AdminAccountPage } from '../pages/admin/AdminAccountPage';
import { AdminNotFoundPage } from '../pages/admin/AdminNotFoundPage';

export function AdminApp() {
  useEffect(() => {
    document.body.dataset.app = 'admin';
    document.title = 'Admin Console — Gift of Nature';
    return () => {
      if (document.body.dataset.app === 'admin') {
        delete document.body.dataset.app;
      }
    };
  }, []);

  return (
    <AuthProvider>
      <div data-app="admin" className="min-h-screen">
        <Routes>
          <Route path="login" element={<AdminLoginPage />} />

          <Route element={<AdminLayout />}>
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
            <Route path="*" element={<AdminNotFoundPage />} />
          </Route>
        </Routes>
      </div>
    </AuthProvider>
  );
}

export default AdminApp;
