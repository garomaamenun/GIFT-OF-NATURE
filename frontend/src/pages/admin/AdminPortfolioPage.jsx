import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { Button, ErrorState, LoadingSpinner, useToast } from '../../components/common/UI';
import { getErrorMessage } from '../../services/api';
import { portfolioApi } from '../../services/queries';
import { resolveMediaUrl, SOCIAL_PLATFORMS } from '../../utils/format';
import { notifyContentUpdated } from '../../utils/sync';

export function AdminPortfolioPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [skillsText, setSkillsText] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [removingImg, setRemovingImg] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['portfolio', 'admin'],
    queryFn: portfolioApi.getAdmin,
  });

  useEffect(() => {
    if (data && !form) {
      setForm({
        full_name: data.full_name || '',
        headline: data.headline || '',
        biography: data.biography || '',
        email: data.email || '',
        location: data.location || '',
        site_title: data.site_title || 'Gift of Nature',
        site_tagline: data.site_tagline || '',
        education: data.education || [],
        experience: data.experience || [],
        achievements: data.achievements || [],
        social_links: {
          youtube: data.social_links?.youtube || '',
          tiktok: data.social_links?.tiktok || '',
          telegram: data.social_links?.telegram || '',
          facebook: data.social_links?.facebook || '',
          phone: data.social_links?.phone || '',
        },
        public_fields: {
          email: true,
          location: true,
          education: true,
          skills: true,
          experience: true,
          achievements: true,
          social_links: true,
          ...(data.public_fields || {}),
        },
      });
      setSkillsText((data.skills || []).join(', '));
    }
  }, [data, form]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const socialClean = {};
      Object.entries(form.social_links).forEach(([k, v]) => {
        if (v && v.trim()) socialClean[k] = v.trim();
      });
      return portfolioApi.update({
        ...form,
        email: form.email.trim() || null,
        location: form.location.trim() || null,
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        social_links: socialClean,
      });
    },
    onSuccess: () => {
      toast('Portfolio saved successfully.');
      notifyContentUpdated(qc, [['portfolio']]);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const handleImage = async (file) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      await portfolioApi.uploadImage(file);
      toast('Profile photo uploaded.');
      notifyContentUpdated(qc, [['portfolio']]);
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleRemoveImage = async () => {
    setRemovingImg(true);
    try {
      await portfolioApi.removeImage();
      toast('Profile photo removed.');
      notifyContentUpdated(qc, [['portfolio']]);
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setRemovingImg(false);
    }
  };

  if (isLoading || !form) return <LoadingSpinner />;
  if (isError) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  const addItem = (key, template) =>
    setForm((f) => ({ ...f, [key]: [...f[key], template] }));
  const removeItem = (key, idx) =>
    setForm((f) => ({ ...f, [key]: f[key].filter((_, i) => i !== idx) }));
  const updateItem = (key, idx, field, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveMutation.mutate();
      }}
      className="space-y-6 max-w-4xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Portfolio & Site Settings</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage your public profile, biography, credentials, and site branding.
          </p>
        </div>
        <Button type="submit" loading={saveMutation.isPending}>
          <Save className="w-4 h-4" /> Save Changes
        </Button>
      </div>

      {/* Site identity & avatar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-bold text-slate-900">Identity & Branding</h2>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">About Me Photo</p>
          <div className="flex flex-wrap items-center gap-5">
            {data?.profile_image_url ? (
              <img
                src={resolveMediaUrl(data.profile_image_url)}
                alt={form.full_name || 'Profile photo'}
                className="w-20 h-20 rounded-2xl object-cover border border-slate-200"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-500">
                No photo
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                {uploadingImg
                  ? 'Uploading...'
                  : data?.profile_image_url
                  ? 'Change Photo'
                  : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingImg || removingImg}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    handleImage(file);
                  }}
                />
              </label>
              {data?.profile_image_url && (
                <Button
                  type="button"
                  variant="secondary"
                  loading={removingImg}
                  disabled={uploadingImg}
                  onClick={handleRemoveImage}
                  className="!text-red-600 !border-red-200 hover:!bg-red-50"
                >
                  <Trash2 className="w-4 h-4" /> Remove Photo
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-500">
            JPEG, PNG, or WebP up to 5 MB. Shown on your About Me page and homepage.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Site Title</label>
            <input
              value={form.site_title}
              onChange={(e) => setForm({ ...form, site_title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Full Name</label>
            <input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Site Tagline</label>
          <input
            value={form.site_tagline}
            onChange={(e) => setForm({ ...form, site_tagline: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Professional Headline</label>
          <input
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Biography</label>
          <textarea
            rows={5}
            value={form.biography}
            onChange={(e) => setForm({ ...form, biography: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Public Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Phone Number</label>
            <input
              type="tel"
              value={form.social_links.phone || ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  social_links: { ...form.social_links, phone: e.target.value },
                })
              }
              placeholder="+1 234 567 8900"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Location</label>
            <input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="City, Country"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">
            Skills (comma-separated)
          </label>
          <input
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="Python, Algorithms, Web Development, Data Science"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
      </section>

      {/* Public Visibility Toggles (FR-PORT-005) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-slate-900 mb-3">Public Display Visibility</h2>
        <div className="flex flex-wrap gap-4 text-sm">
          {Object.keys(form.public_fields).map((field) => (
            <label key={field} className="inline-flex items-center gap-2 capitalize cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.public_fields[field])}
                onChange={(e) =>
                  setForm({
                    ...form,
                    public_fields: { ...form.public_fields, [field]: e.target.checked },
                  })
                }
              />
              {field.replace('_', ' ')}
            </label>
          ))}
        </div>
      </section>

      {/* Education */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Education</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => addItem('education', { institution: '', degree: '', field: '', period: '', description: '' })}
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>
        {form.education.map((edu, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input placeholder="Institution" value={edu.institution} onChange={(e) => updateItem('education', idx, 'institution', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Degree" value={edu.degree} onChange={(e) => updateItem('education', idx, 'degree', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Field of Study" value={edu.field || ''} onChange={(e) => updateItem('education', idx, 'field', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Period (e.g. 2018 – 2022)" value={edu.period || ''} onChange={(e) => updateItem('education', idx, 'period', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
            </div>
            <button type="button" onClick={() => removeItem('education', idx)} className="text-xs text-red-600 font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Trash2 className="w-3 h-3" /> Remove
            </button>
          </div>
        ))}
      </section>

      {/* Experience */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Experience</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => addItem('experience', { role: '', organization: '', period: '', description: '' })}
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>
        {form.experience.map((exp, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input placeholder="Role / Title" value={exp.role} onChange={(e) => updateItem('experience', idx, 'role', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Organization" value={exp.organization} onChange={(e) => updateItem('experience', idx, 'organization', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Period" value={exp.period || ''} onChange={(e) => updateItem('experience', idx, 'period', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
            </div>
            <textarea rows={2} placeholder="Brief summary" value={exp.description || ''} onChange={(e) => updateItem('experience', idx, 'description', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
            <button type="button" onClick={() => removeItem('experience', idx)} className="text-xs text-red-600 font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Trash2 className="w-3 h-3" /> Remove
            </button>
          </div>
        ))}
      </section>

      {/* Achievements */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Achievements</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => addItem('achievements', { title: '', issuer: '', year: '', description: '' })}
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>
        {form.achievements.map((ach, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input placeholder="Achievement Title" value={ach.title} onChange={(e) => updateItem('achievements', idx, 'title', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Issuer" value={ach.issuer || ''} onChange={(e) => updateItem('achievements', idx, 'issuer', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
              <input placeholder="Year" value={ach.year || ''} onChange={(e) => updateItem('achievements', idx, 'year', e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
            </div>
            <button type="button" onClick={() => removeItem('achievements', idx)} className="text-xs text-red-600 font-semibold inline-flex items-center gap-1 cursor-pointer">
              <Trash2 className="w-3 h-3" /> Remove
            </button>
          </div>
        ))}
      </section>

      {/* Social Links */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-bold text-slate-900">Social Links</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SOCIAL_PLATFORMS.map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                {label}
              </label>
              <input
                type="url"
                placeholder={placeholder}
                value={form.social_links[key] || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    social_links: { ...form.social_links, [key]: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end pb-6">
        <Button type="submit" size="lg" loading={saveMutation.isPending}>
          <Save className="w-4 h-4" /> Save Portfolio
        </Button>
      </div>
    </form>
  );
}
