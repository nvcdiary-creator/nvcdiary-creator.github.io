import React, { useState } from 'react';
import { Building2, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NVC_DEPARTMENTS } from '../types';
import { NepalEmblem } from './NepalEmblem';

export const OnboardingForm: React.FC = () => {
  const {
    firebaseUser,
    supervisors,
    branchSupervisorIds,
    branchAssignmentsLoading,
    createInitialProfile,
    signOut,
  } = useAuth();

  const [name, setName] = useState(firebaseUser?.displayName || '');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assignedSupervisorId = branchSupervisorIds[department] || '';
  const assignedSupervisor = supervisors.find((supervisor) => supervisor.uid === assignedSupervisorId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !designation.trim() || !department.trim()) {
      setError('कृपया पूरा नाम, पद र महाशाखा/शाखा अनिवार्य रूपमा भर्नुहोस्।');
      return;
    }
    if (branchAssignmentsLoading || !assignedSupervisorId) {
      setError('यस शाखाको सुपरीवेक्षक Admin बाट तोकिएको छैन। कृपया प्रशासनलाई सम्पर्क गर्नुहोस्।');
      return;
    }

    setSubmitting(true);
    try {
      await createInitialProfile({
        name,
        designation,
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
            कर्मचारी प्रोफाइल सेटअप
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            पहिलो पटक प्रवेश गर्नुभएकोमा स्वागत छ। डायरी प्रयोग गर्न आफ्नो आधिकारिक विवरण र शाखा
            निश्चित गर्नुहोस्।
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="mt-6 space-y-5">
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
                  शाखा *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="onb-dept"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                  >
                    <option value="">शाखा छान्नुहोस्</option>
                    {NVC_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div>
              <p className="block text-xs font-semibold text-slate-700 mb-1.5">
                शाखा प्रमुख / सुपरीवेक्षक
              </p>
              <div className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-700">
                {branchAssignmentsLoading
                  ? 'शाखा प्रमुख सूची लोड हुँदैछ...'
                  : assignedSupervisor
                    ? `${assignedSupervisor.name} — ${assignedSupervisor.designation}`
                    : assignedSupervisorId
                      ? 'यस शाखाको प्रमुख तोकिएको छ।'
                      : 'यस शाखाको प्रमुख Admin ले तोकेपछि मात्र दर्ता गर्न सकिन्छ।'}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || branchAssignmentsLoading || !assignedSupervisorId}
            className="mt-7 w-full py-2.5 px-5 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'सुरक्षित गरिँदैछ...' : 'प्रोफाइल सुरक्षित गरी अघि बढ्नुहोस्'}
          </button>
        </form>
      </main>
    </div>
  );
};
