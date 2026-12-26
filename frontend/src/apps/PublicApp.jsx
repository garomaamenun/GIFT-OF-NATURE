import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

import { HomePage } from '../pages/HomePage';
import { AboutPage } from '../pages/AboutPage';
import { CoursesPage } from '../pages/CoursesPage';
import { CourseDetailPage } from '../pages/CourseDetailPage';
import { LessonPage } from '../pages/LessonPage';
// PLACEHOLDER: Study Materials (PDF) pages disabled while Cloudflare R2 is a placeholder
// import { MaterialsPage } from '../pages/MaterialsPage';
import { ContactPage } from '../pages/ContactPage';
import { NotFoundPage } from '../pages/NotFoundPage';

export function PublicApp() {
  useEffect(() => {
    document.body.dataset.app = 'public';
    return () => {
      if (document.body.dataset.app === 'public') {
        delete document.body.dataset.app;
      }
    };
  }, []);

  return (
    <div data-app="public" className="min-h-screen">
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/:slug" element={<CourseDetailPage />} />
          <Route path="lessons/:slug" element={<LessonPage />} />
          {/* PLACEHOLDER: Re-enable when Cloudflare R2 PDF storage is configured */}
          {/* <Route path="materials" element={<MaterialsPage />} /> */}
          <Route path="contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </div>
  );
}

export default PublicApp;
