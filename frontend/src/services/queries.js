import { api } from './api';

export const authApi = {
  login: async (payload) => (await api.post('/auth/login', payload)).data.data,
  logout: async () => (await api.post('/auth/logout')).data.data,
  me: async () => (await api.get('/auth/me')).data.data,
  updateCredentials: async (payload) =>
    (await api.put('/auth/credentials', payload)).data.data,
};

export const portfolioApi = {
  getPublic: async () => (await api.get('/portfolio')).data.data,
  getAdmin: async () => (await api.get('/portfolio/admin')).data.data,
  update: async (payload) => (await api.put('/portfolio', payload)).data.data,
  uploadImage: async (file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post('/portfolio/image', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
      },
    });
    return res.data.data;
  },
  removeImage: async () => (await api.delete('/portfolio/image')).data.data,
};

export const categoriesApi = {
  listPublic: async () => (await api.get('/categories')).data.data,
  getPublic: async (slug) => (await api.get(`/categories/${slug}`)).data.data,
  listAdmin: async () => (await api.get('/categories/admin/all')).data.data,
  create: async (payload) => (await api.post('/categories', payload)).data.data,
  update: async (id, payload) => (await api.put(`/categories/${id}`, payload)).data.data,
  remove: async (id, options) => {
    const params = {};
    if (typeof options === 'string' && options) {
      params.reassign_to_id = options;
    } else if (options && typeof options === 'object') {
      if (options.reassignToId) params.reassign_to_id = options.reassignToId;
      if (options.unassign) params.unassign = true;
    }
    return api.delete(`/categories/${id}`, {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
  },
};

export const coursesApi = {
  listPublic: async (params = {}) => (await api.get('/courses', { params })).data,
  getPublic: async (slug) => (await api.get(`/courses/${slug}`)).data.data,
  listAdmin: async (params = {}) => (await api.get('/courses/admin/all', { params })).data,
  getAdmin: async (id) => (await api.get(`/courses/admin/${id}`)).data.data,
  create: async (payload) => (await api.post('/courses', payload)).data.data,
  update: async (id, payload) => (await api.put(`/courses/${id}`, payload)).data.data,
  remove: async (id) => api.delete(`/courses/${id}`),
  uploadThumbnail: async (id, file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post(`/courses/${id}/thumbnail`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
      },
    });
    return res.data.data;
  },
  removeThumbnail: async (id) => (await api.delete(`/courses/${id}/thumbnail`)).data.data,
};

export const chaptersApi = {
  listAdmin: async (courseId) => (await api.get(`/courses/${courseId}/chapters/admin`)).data.data,
  create: async (courseId, payload) =>
    (await api.post(`/courses/${courseId}/chapters`, payload)).data.data,
  update: async (id, payload) => (await api.put(`/chapters/${id}`, payload)).data.data,
  reorder: async (courseId, chapterIds) =>
    (await api.put(`/courses/${courseId}/chapters/reorder`, { chapter_ids: chapterIds })).data.data,
  remove: async (id) => api.delete(`/chapters/${id}`),
};

export const lessonsApi = {
  listPublic: async (params = {}) => (await api.get('/lessons', { params })).data,
  getPublic: async (slug) => (await api.get(`/lessons/${slug}`)).data.data,
  listAdmin: async (params = {}) => (await api.get('/lessons/admin/all', { params })).data,
  create: async (chapterId, payload) =>
    (await api.post(`/chapters/${chapterId}/lessons`, payload)).data.data,
  update: async (id, payload) => (await api.put(`/lessons/${id}`, payload)).data.data,
  remove: async (id) => api.delete(`/lessons/${id}`),
  // PLACEHOLDER: Lesson thumbnail upload disabled while Cloudflare R2 is a placeholder.
  // uploadThumbnail: async (id, file, onProgress) => {
  //   const form = new FormData();
  //   form.append('file', file);
  //   const res = await api.post(`/lessons/${id}/thumbnail`, form, {
  //     headers: { 'Content-Type': 'multipart/form-data' },
  //     onUploadProgress: (e) => {
  //       if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
  //     },
  //   });
  //   return res.data.data;
  // },
};

// PLACEHOLDER: Study Materials (PDF) API client disabled while Cloudflare R2 is a placeholder.
// export const materialsApi = {
//   listPublic: async (params = {}) => (await api.get('/materials', { params })).data,
//   getDownloadUrl: async (id, mode = 'attachment') =>
//     (await api.get(`/materials/${id}/download`, { params: { mode } })).data.data,
//   listAdmin: async (params = {}) => (await api.get('/materials/admin/all', { params })).data,
//   upload: async (formData, onProgress) => {
//     const res = await api.post('/materials/upload', formData, {
//       headers: { 'Content-Type': 'multipart/form-data' },
//       onUploadProgress: (e) => {
//         if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
//       },
//     });
//     return res.data.data;
//   },
//   update: async (id, payload) => (await api.put(`/materials/${id}`, payload)).data.data,
//   remove: async (id) => api.delete(`/materials/${id}`),
// };

export const contactApi = {
  submit: async (payload) => (await api.post('/contact', payload)).data.data,
  listAdmin: async (params = {}) => (await api.get('/contact/messages', { params })).data,
  markRead: async (id, isRead) =>
    (await api.patch(`/contact/messages/${id}`, { is_read: isRead })).data.data,
  remove: async (id) => api.delete(`/contact/messages/${id}`),
};

export const dashboardApi = {
  stats: async () => (await api.get('/dashboard/stats')).data.data,
  recentContent: async (limit = 10) =>
    (await api.get('/dashboard/recent-content', { params: { limit } })).data.data,
  recentMessages: async (limit = 5) =>
    (await api.get('/dashboard/recent-messages', { params: { limit } })).data.data,
};
