import React, { useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NVC_DEPARTMENTS, SCHEMA_LIMITS } from '../types';

export const ProfileSettingsView: React.FC = () => {
  const { profile, supervisors, updateUserProfile } = useAuth();
  const [name, setName] = useState(profile?.name || '');
  const [designation, setDesignation] = useState(profile?.designation || '');
  const [department, setDepartment] = useState(profile?.department || NVC_DEPARTMENTS[0]);
  const [supervisorId, setSupervisorId] = useState(profile?.supervisorId || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);

    if (!name.trim() || !designation.trim()) {
      setError('कृपया पूरा नाम र पद अनिवार्य रूपमा भर्नुहोस्।');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({
        name,
        designation,
        department,
        supervisorId,
      });
      setSavedMsg('तपाईंको प्रोफाइल विवरण सफलतापूर्वक अद्यावधिक गरियो।');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अद्यावधिक गर्न सकिएन।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">प्रोफाइल तथा पद विवरण</h2>
        <p className="mt-1 text-sm text-slate-600">
          आफ्नो नाम, पद, महाशाखा तथा सुपरीवेक्षक विवरण यहाँबाट अद्यावधिक गर्न सकिन्छ।
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="pb-4 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            प्रणाली भूमिका:{' '}
            <strong className="text-[#1e3a8a]">
              {profile.role === 'supervisor' ? 'सुपरीवेक्षक (Supervisor)' : 'कर्मचारी (Employee)'}
            </strong>
          </span>
          <span className="font-mono-tabular">ID: {profile.uid.slice(0, 12)}...</span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div>
          <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            पूरा नाम *
          </label>
          <input
            id="prof-name"
            type="text"
            required
            maxLength={SCHEMA_LIMITS.NAME_MAX_LEN}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-desig" className="block text-xs font-semibold text-slate-700 mb-1.5">
              पद / दर्जा *
            </label>
            <input
              id="prof-desig"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.DESIGNATION_MAX_LEN}
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          <div>
            <label htmlFor="prof-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
              महाशाखा / शाखा *
            </label>
            <select
              id="prof-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              {NVC_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        {profile.role === 'employee' && (
          <div>
            <label htmlFor="prof-sup" className="block text-xs font-semibold text-slate-700 mb-1.5">
              सुपरीवेक्षक छनोट
            </label>
            <select
              id="prof-sup"
              value={supervisorId}
              disabled={Boolean(profile.supervisorId)}
              onChange={(e) => setSupervisorId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-600 focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="">-- सुपरीवेक्षक तोकिएको छैन --</option>
              {supervisors.map((sup) => (
                <option key={sup.uid} value={sup.uid}>
                  {sup.name} — {sup.designation} ({sup.department})
                </option>
              ))}
            </select>
            {profile.supervisorId && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                सुरक्षा नीतिका कारण एक पटक तोकिएको सुपरीवेक्षक कर्मचारी स्वयंले परिवर्तन गर्न मिल्दैन।
              </p>
            )}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'सुरक्षित गरिँदैछ...' : 'परिवर्तन सुरक्षित गर्नुहोस्'}
          </button>
        </div>
      </form>
    </div>
  );
};
