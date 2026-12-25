import { useState } from 'react';
import { BookOpen, Download, Eye, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../../services/api';
import { materialsApi } from '../../services/queries';
import { formatBytes, formatDate } from '../../utils/format';
import { Badge, Button, useToast } from '../common/UI';

export function MaterialCard({ material, compact = false }) {
  const toast = useToast();
  const [busyMode, setBusyMode] = useState(null);

  const handleOpen = async (mode) => {
    setBusyMode(mode);
    try {
      const data = await materialsApi.getDownloadUrl(material.id, mode);
      if (mode === 'inline') {
        window.open(data.url, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = data.url;
        a.download = data.original_filename || 'document.pdf';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (err) {
      toast(getErrorMessage(err, 'Could not access this document right now.'), 'error');
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 hover:border-navy-200 hover:shadow-sm transition-all">
      <div className="flex items-start gap-4 min-w-0">
        <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge tone="slate">PDF</Badge>
            <span className="text-xs text-slate-500">{formatBytes(material.file_size)}</span>
            {material.category && <Badge tone="teal">{material.category.name}</Badge>}
          </div>
          <h3 className="font-bold text-slate-900 text-base truncate">{material.title}</h3>
          {!compact && material.description && (
            <p className="text-sm text-slate-600 mt-1 line-clamp-2">{material.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            {material.course_slug && (
              <Link
                to={`/courses/${material.course_slug}`}
                className="inline-flex items-center gap-1 text-navy-700 hover:underline font-medium"
              >
                <BookOpen className="w-3 h-3" /> {material.course_title}
              </Link>
            )}
            <span>{formatDate(material.created_at)}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:pl-4">
        <Button
          variant="secondary"
          size="sm"
          loading={busyMode === 'inline'}
          onClick={() => handleOpen('inline')}
        >
          <Eye className="w-3.5 h-3.5" /> View
        </Button>
        <Button
          variant="primary"
          size="sm"
          loading={busyMode === 'attachment'}
          onClick={() => handleOpen('attachment')}
        >
          <Download className="w-3.5 h-3.5" /> Download
        </Button>
      </div>
    </div>
  );
}
