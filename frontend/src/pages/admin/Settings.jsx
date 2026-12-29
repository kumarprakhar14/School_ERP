import { useState, useEffect, useRef } from 'react';
import api from '../../lib/api';
import { Save, Upload, Trash2, AlertTriangle } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { toast } from 'sonner';
import { DEFAULT_THEME_COLOR, THEME_COLOR_PRESETS } from '../../styles/pdfTokens';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import { FormSkeleton } from '../../components/ui/Skeleton';

export default function Settings() {
  const [settings, setSettings] = useState({ themeColor: DEFAULT_THEME_COLOR, description: '', logoUrl: '', schoolName: '', merchantName: '', upiId: '' });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const logoBlobUrlRef = useRef(null);
  const fetchProfile = useAuthStore(state => state.fetchProfile);

  const fetchSettings = async () => {
    try {
      setLoadError(false);
      const res = await api.get('/schools/settings');
      if (res.data?.settings) {
        setSettings({ ...res.data.settings, schoolName: res.data.name });
      } else if (res.data) {
        setSettings({ themeColor: DEFAULT_THEME_COLOR, description: '', logoUrl: '', schoolName: res.data.name });
      }
    } catch (error) {
      console.error('Failed to fetch settings', error);
      setLoadError(true);
      toast.error(error.response?.data?.message || 'Failed to load school settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    return () => {
      if (logoBlobUrlRef.current) {
        URL.revokeObjectURL(logoBlobUrlRef.current);
      }
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const formDataToSend = new FormData();
      formDataToSend.append('themeColor', settings.themeColor || '');
      formDataToSend.append('description', settings.description || '');
      formDataToSend.append('merchantName', settings.merchantName || '');
      formDataToSend.append('upiId', settings.upiId || '');
      
      if (logoFile) {
        formDataToSend.append('logo', logoFile);
      } else {
        formDataToSend.append('logoUrl', settings.logoUrl || '');
      }

      await api.put('/schools/settings', formDataToSend, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      document.documentElement.style.setProperty('--app-theme-color', settings.themeColor);
      toast.success('Settings saved successfully!');
      fetchProfile();
    } catch (error) {
      console.error('Failed to save', error);
      toast.error('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Image size should be less than 2MB');
        return;
      }
      if (logoBlobUrlRef.current) {
        URL.revokeObjectURL(logoBlobUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      logoBlobUrlRef.current = nextUrl;
      setLogoFile(file);
      setSettings({ ...settings, logoUrl: nextUrl });
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto pb-8">
        <PageHeader
          title="School Settings"
          subtitle="Configure your school's brand color, logo, description, and UPI collection account."
        />
        <FormSkeleton />
      </div>
    );
  }

  const activeColor = settings.themeColor || DEFAULT_THEME_COLOR;

  return (
    <div className="max-w-3xl mx-auto pb-8">
      <PageHeader
        title="School Settings"
        subtitle="Configure your school's brand color, logo, description, and UPI collection account."
      />

      {loadError ? (
        <EmptyState
          variant="error"
          icon={AlertTriangle}
          title="Couldn't load school settings"
          description="This is usually temporary — check your connection and try again. Saving is disabled until your current settings load, so nothing gets overwritten by accident."
          onRetry={fetchSettings}
        />
      ) : (
      <div className="bg-surface rounded-2xl border border-hairline overflow-hidden">
        <form onSubmit={handleSave} className="p-6 sm:p-8 space-y-6">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">School Name</label>
            <input
              type="text"
              readOnly
              value={settings.schoolName || ''}
              className="w-full border border-hairline bg-surface-subtle text-ink-muted rounded-xl px-3.5 py-2.5 text-sm outline-none cursor-not-allowed"
            />
            <p className="text-xs text-amber-700 mt-1.5 font-medium">Please contact Super Admin to update your school's registered name.</p>
          </div>

          <div className="pt-4 border-t border-hairline">
            <label className="block text-sm font-semibold text-ink mb-2">Theme Color</label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="color"
                value={activeColor}
                onChange={(e) => setSettings({ ...settings, themeColor: e.target.value })}
                className="h-11 w-11 rounded-xl border border-hairline cursor-pointer overflow-hidden p-0.5 bg-surface shrink-0"
              />
              <span className="text-xs text-ink-secondary font-mono bg-surface-subtle px-3 py-2 rounded-xl border border-hairline">
                {activeColor}
              </span>
              <div className="flex flex-wrap items-center gap-2 ml-0 sm:ml-2">
                {THEME_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setSettings({ ...settings, themeColor: preset.value })}
                    title={preset.name}
                    className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                      activeColor.toLowerCase() === preset.value.toLowerCase()
                        ? 'border-ink scale-110'
                        : 'border-surface hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.value }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-hairline">
            <label className="block text-sm font-semibold text-ink mb-2">School Logo</label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <div className="flex-shrink-0 h-24 w-24 bg-surface-subtle border-2 border-dashed border-hairline-strong rounded-2xl flex items-center justify-center overflow-hidden relative group">
                {settings.logoUrl ? (
                  <img src={settings.logoUrl} alt="Logo Preview" className="h-full w-full object-contain p-2" />
                ) : (
                  <Upload className="w-7 h-7 text-ink-muted group-hover:text-blue-600 transition-colors" />
                )}
                <div className="absolute inset-0 bg-ink/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-white text-xs font-semibold">Change</span>
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  title="Upload Logo"
                />
              </div>
              <div className="flex-1">
                <p className="text-sm text-ink-secondary">
                  Upload a high-resolution logo for your school.
                </p>
                <p className="text-xs text-ink-muted mt-1 mb-3">Recommended size: 256×256px. Max size: 2MB (PNG, JPG, WebP).</p>
                {settings.logoUrl && (
                  <Button
                    variant="danger-soft"
                    size="sm"
                    onClick={() => { setSettings({ ...settings, logoUrl: '' }); setLogoFile(null); }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Logo
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-hairline">
            <label className="block text-sm font-semibold text-ink mb-1.5">School Description</label>
            <textarea
              rows={4}
              value={settings.description || ''}
              onChange={(e) => setSettings({ ...settings, description: e.target.value })}
              className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm bg-surface-subtle text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
              placeholder="A brief description of your school..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-hairline">
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">Merchant Name (UPI)</label>
              <input
                type="text"
                value={settings.merchantName || ''}
                onChange={(e) => setSettings({ ...settings, merchantName: e.target.value })}
                className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm bg-surface-subtle text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
                placeholder="e.g., ABC Public School"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-ink mb-1.5">School UPI ID</label>
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                className="w-full border border-hairline rounded-xl px-3.5 py-2.5 text-sm font-mono bg-surface-subtle text-ink placeholder:text-ink-subtle focus:bg-surface focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-colors"
                placeholder="e.g., abcschool@okaxis"
              />
            </div>
          </div>

          <div className="pt-5 border-t border-hairline flex justify-end">
            <Button type="submit" loading={saving} size="lg">
              {!saving && <Save className="w-4 h-4" />}
              Save Changes
            </Button>
          </div>
        </form>
      </div>
      )}
    </div>
  );
}
