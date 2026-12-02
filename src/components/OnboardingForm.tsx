import React, { useState } from 'react';
import { Building2, LogOut, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NVC_DEPARTMENTS, UserRole } from '../types';
import { NepalEmblem } from './NepalEmblem';

export const OnboardingForm: React.FC = () => {
  const { firebaseUser, supervisors, createInitialProfile, signOut } = useAuth();

  const [name, setName] = useState(firebaseUser?.displayName || '');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState<string>(NVC_DEPARTMENTS[0]);
  const [role, setRole] = useState<UserRole>('employee');
  const [supervisorId, setSupervisorId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !designation.trim() || !department.trim()) {
      setError('कृपया पूरा नाम, पद र महाशाखा/शाखा अनिवार्य रूपमा भर्नुहोस्।');
      return;
    }

    setSubmitting(true);
    try {
      await createInitialProfile({
        name,
        designation,
        role,
        supervisorId: role === 'employee' ? supervisorId : '',
        department,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'प्रोफाइल सुरक्षित गर्न सकिएन। पुनः प्रयास गर्नुहोस्।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="h-1.5 bg-[#dc2626] w-full" />
      <header className="bg-white border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NepalEmblem className="w-9 h-9" />
            <div>
              <p className="text-[11px] font-medium text-[#dc2626]">नेपाल सरकार</p>
              <h1 className="text-sm font-bold text-[#1e3a8a]">राष्ट्रिय सतर्कता केन्द्र</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            लग-आउट
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-8">
        <form
          onSubmit={handleSubmit}
          className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
        >
          <h2 className="text-xl font-bold text-slate-900">
            कर्मचारी / सुपरीवेक्षक प्रोफाइल सेटअप
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            पहिलो पटक प्रवेश गर्नुभएकोमा स्वागत छ। प्रणाली प्रयोग गर्न आफ्नो आधिकारिक विवरण र भूमिका
            निश्चित गर्नुहोस्।
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6 space-y-5">
            {/* Role Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                तपाईंको भूमिका छान्नुहोस् *
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('employee')}
                  className={`flex items-center gap-2.5 p-3.5 rounded-lg border text-left transition-colors ${
                    role === 'employee'
                      ? 'border-[#1e3a8a] bg-blue-50/70 text-[#1e3a8a]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <UserCheck className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">कर्मचारी</p>
                    <p className="text-[11px] text-slate-500">Employee · दैनिक कार्य अभिलेख</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('supervisor')}
                  className={`flex items-center gap-2.5 p-3.5 rounded-lg border text-left transition-colors ${
                    role === 'supervisor'
                      ? 'border-[#1e3a8a] bg-blue-50/70 text-[#1e3a8a]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Shield className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">सुपरीवेक्षक</p>
                    <p className="text-[11px] text-slate-500">Supervisor · टोली समीक्षा र स्वीकृति</p>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="onb-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                पूरा नाम *
              </label>
              <input
                id="onb-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="जस्तै: रमेश प्रसाद अधिकारी"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-desig" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  पद / दर्जा *
                </label>
                <input
                  id="onb-desig"
                  type="text"
                  required
                  maxLength={100}
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="जस्तै: शाखा अधिकृत / उपसचिव"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                />
              </div>

              <div>
                <label htmlFor="onb-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  महाशाखा / शाखा *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="onb-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                  >
                    {NVC_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {role === 'employee' && (
              <div>
                <label htmlFor="onb-sup" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  सुपरीवेक्षक छान्नुहोस् (प्रमाणीकरणका लागि)
                </label>
                <select
                  id="onb-sup"
                  value={supervisorId}
                  onChange={(e) => setSupervisorId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  <option value="">
                    {supervisors.length > 0
                      ? 'सुपरीवेक्षक छान्नुहोस् (वा पछि प्रोफाइलबाट तोक्नुहोस्)'
                      : 'हाल कुनै सुपरीवेक्षक दर्ता भएका छैनन् (पछि प्रोफाइलबाट तोक्नुहोस्)'}
                  </option>
                  {supervisors.map((sup) => (
                    <option key={sup.uid} value={sup.uid}>
                      {sup.name} — {sup.designation} ({sup.department})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  तपाईंले पेश गर्नुभएको दैनिक तथा साप्ताहिक कार्य विवरण छनोट गरिएको सुपरीवेक्षकले मात्र
                  हेर्न र स्वीकृत गर्न सक्नुहुनेछ।
                </p>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-7 w-full py-2.5 px-5 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'सुरक्षित गरिँदैछ...' : 'प्रोफाइल सुरक्षित गरी अघि बढ्नुहोस्'}
          </button>
        </form>
      </main>
    </div>
  );
};
