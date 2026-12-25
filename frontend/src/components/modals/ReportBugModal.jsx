import { useState } from 'react';
import { X, Upload } from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import ModalShell from '../ui/ModalShell';
import Button from '../ui/Button';

export default function ReportBugModal({ isOpen, onClose }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileChange = (e) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      if (files.length + selectedFiles.length > 3) {
        toast.error('You can only upload up to 3 screenshots.');
        return;
      }
      setFiles([...files, ...selectedFiles]);
    }
    e.target.value = '';
  };

  const removeFile = (index) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      toast.error('Title and description are required.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('description', description);

    files.forEach((file) => {
      formData.append('screenshots', file);
    });

    setIsSubmitting(true);
    try {
      await api.post('/bugs', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Bug report submitted successfully! Thank you.');
      setTitle('');
      setDescription('');
      setFiles([]);
      onClose();
    } catch {
      toast.error('Failed to submit bug report. Please try again later.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Report an Issue"
      subtitle="Share what happened so our team can investigate."
      disableClose={isSubmitting}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5">
            Issue Title <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Cannot view student profile"
            className="w-full px-3.5 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5">
            Description <span className="text-red-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Please provide steps to reproduce the issue..."
            className="w-full px-3.5 py-2.5 text-sm bg-surface border border-hairline rounded-xl text-ink placeholder:text-ink-subtle focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-ink mb-1.5">
            Screenshots (Optional, max 3)
          </label>
          <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-hairline border-dashed rounded-xl bg-surface-subtle hover:border-hairline-strong transition-colors relative">
            <div className="space-y-1 text-center">
              <Upload className="mx-auto h-7 w-7 text-ink-muted" />
              <div className="flex text-sm text-ink-secondary justify-center">
                <label
                  htmlFor="file-upload"
                  className="relative cursor-pointer rounded-md font-semibold text-blue-600 hover:text-blue-700 focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-blue-500"
                >
                  <span>Upload a file</span>
                  <input
                    id="file-upload"
                    name="file-upload"
                    type="file"
                    className="sr-only"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    disabled={files.length >= 3}
                  />
                </label>
                <p className="pl-1 text-ink-muted">or drag and drop</p>
              </div>
              <p className="text-xs text-ink-muted">PNG, JPG, WebP up to 5MB</p>
            </div>
          </div>

          {files.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {files.map((file, idx) => (
                <div key={idx} className="flex items-center bg-blue-50 text-blue-800 px-3 py-1.5 rounded-lg text-xs font-medium border border-blue-200">
                  <span className="truncate max-w-file-chip">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="ml-2 text-blue-600 hover:text-blue-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2.5 pt-4 border-t border-hairline">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isSubmitting ? 'Submitting...' : 'Submit Report'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
