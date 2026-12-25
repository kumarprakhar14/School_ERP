import { useState, useEffect, useRef } from 'react';
import api from '../../lib/api';
import { Save, Settings as SettingsIcon, Upload, Trash2 } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { toast } from 'sonner';
import { DEFAULT_THEME_COLOR } from '../../styles/pdfTokens';

export default function Settings() {
  const [settings, setSettings] = useState({ themeColor: DEFAULT_THEME_COLOR, description: '', logoUrl: '', schoolName: '', merchantName: '', upiId: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const logoBlobUrlRef = useRef(null);
  const fetchProfile = useAuthStore(state => state.fetchProfile);

  const fetchSettings = async () => {
    try {
      const res = await api.get('/schools/settings');
      if (res.data?.settings) {
        setSettings({ ...res.data.settings, schoolName: res.data.name });
      } else if (res.data) {
        setSettings({ themeColor: DEFAULT_THEME_COLOR, description: '', logoUrl: '', schoolName: res.data.name });
      }
    } catch (error) {
      console.error('Failed to fetch settings', error);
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

  if (loading) return <div className="p-8 text-center flex justify-center"><span className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span></div>;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center mb-6">
        <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mr-4 shadow-sm border border-blue-200/50">
          <SettingsIcon className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">School Settings</h1>
          <p className="text-sm text-gray-500 mt-0.5">Update your school's branding and description</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-card border border-gray-100 overflow-hidden relative">
        <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-blue-50 to-transparent opacity-50 pointer-events-none"></div>
        <form onSubmit={handleSave} className="p-6 space-y-6 relative z-10">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">School Name</label>
            <input
              type="text"
              readOnly
              value={settings.schoolName || ''}
              className="w-full border border-gray-200 bg-gray-50 text-gray-500 rounded-xl p-3 text-sm outline-none cursor-not-allowed shadow-sm"
            />
            <p className="text-xs text-amber-600 mt-2 font-medium">Please contact super admin to update your school's name.</p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Theme Color</label>
            <div className="flex items-center space-x-4">
              <div className="relative">
                <input
                  type="color"
                  value={settings.themeColor || DEFAULT_THEME_COLOR}
                  onChange={(e) => setSettings({ ...settings, themeColor: e.target.value })}
                  className="h-12 w-12 rounded-xl border border-gray-200 cursor-pointer overflow-hidden p-0 bg-transparent"
                />
              </div>
              <span className="text-sm text-gray-500 font-mono bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">{settings.themeColor || DEFAULT_THEME_COLOR}</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">School Logo</label>
            <div className="flex items-center space-x-6">
              <div className="flex-shrink-0 h-24 w-24 bg-gray-50 border-2 border-dashed border-gray-300 rounded-2xl flex items-center justify-center overflow-hidden relative group">
                {settings.logoUrl ? (
                  <img src={settings.logoUrl} alt="Logo Preview" className="h-full w-full object-contain p-2" />
                ) : (
                  <Upload className="w-8 h-8 text-gray-400 group-hover:text-blue-500 transition-colors" />
                )}
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-white text-xs font-medium">Change</span>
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
                <p className="text-sm text-gray-500">
                  Upload a high-resolution logo for your school.
                </p>
                <p className="text-xs text-gray-400 mt-1 mb-3">Recommended size: 256x256px. Max size: 2MB. (PNG, JPG)</p>
                {settings.logoUrl && (
                  <button
                    type="button"
                    onClick={() => { setSettings({ ...settings, logoUrl: '' }); setLogoFile(null); }}
                    className="flex items-center px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors border border-red-100"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">School Description</label>
            <textarea
              rows={4}
              value={settings.description || ''}
              onChange={(e) => setSettings({ ...settings, description: e.target.value })}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-shadow shadow-sm placeholder-gray-400"
              placeholder="A brief description of your school..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Merchant Name (UPI)</label>
              <input
                type="text"
                value={settings.merchantName || ''}
                onChange={(e) => setSettings({ ...settings, merchantName: e.target.value })}
                className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-shadow shadow-sm placeholder-gray-400"
                placeholder="e.g., ABC Public School"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">School UPI ID</label>
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-shadow shadow-sm placeholder-gray-400"
                placeholder="e.g., abcschool@okaxis"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl shadow-md hover:shadow-lg hover:opacity-90 transition-all font-medium text-sm disabled:opacity-70 focus:ring-4 focus:ring-blue-200"
            >
              {saving ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin mr-2"></span> : <Save className="w-4 h-4 mr-2" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
