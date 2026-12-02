import React from 'react';
import { Calendar, CheckCircle2, ClipboardList, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatBsDisplay, getTodayBs } from '../utils/nepaliCalendar';
import { NepalEmblem } from './NepalEmblem';

export const LoginScreen: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();
  const todayBs = formatBsDisplay(getTodayBs(), { includeWeekday: true });

  return (
    <div className="min-h-screen relative flex flex-col bg-slate-900">
      {/* Full-bleed institutional background photo with measured contrast scrim */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <img
          src="/assets/aistudio/homepage_776638b4.jpg"
          alt="राष्ट्रिय सतर्कता केन्द्र भवन"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0f172a]/85 via-[#1e3a8a]/75 to-[#0f172a]/85" />
      </div>

      {/* Top official crimson/navy bar */}
      <div className="relative z-10 h-1.5 bg-[#dc2626] w-full" />
      <header className="relative z-10 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <NepalEmblem className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#dc2626] truncate">
                नेपाल सरकार
              </p>
              <h1 className="text-base sm:text-lg font-bold text-[#1e3a8a] truncate">
                राष्ट्रिय सतर्कता केन्द्र
              </h1>
            </div>
          </div>
          <span className="hidden sm:inline-block text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap shrink-0">
            {todayBs}
          </span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white/95 backdrop-blur-md border border-white/30 rounded-2xl overflow-hidden shadow-2xl">
          {/* Left institutional column */}
          <div className="lg:col-span-7 bg-[#1e3a8a]/95 text-white p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-blue-200 tracking-wide">
                National Vigilance Centre · Singha Durbar, Kathmandu
              </p>
              <h2 className="mt-3 text-2xl sm:text-3xl font-bold leading-snug text-balance">
                कर्मचारी कार्यबोझ विश्लेषण तथा दैनिक कार्य सम्पादन प्रणाली
              </h2>
              <p className="mt-4 text-sm text-blue-100 leading-relaxed">
                राष्ट्रिय सतर्कता केन्द्र अन्तर्गतका कर्मचारी तथा सुपरीवेक्षकहरूले दैनिक कार्य सूची,
                सम्पादित कार्य विवरण, समय खर्च र कार्यबोझ विश्लेषण विक्रम संवत् (वि.सं.) पात्रोका
                आधारमा अभिलेख तथा प्रमाणीकरण गर्ने आधिकारिक प्रणाली।
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-blue-100">
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">स्वदेशी वि.सं. पात्रो</p>
                  <p className="mt-0.5 text-blue-200">बैशाख–चैत मिति तथा साप्ताहिक चक्र</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ClipboardList className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">सूचीकृत र अन्य कार्य</p>
                  <p className="mt-0.5 text-blue-200">दैनिक समय र संख्याको सटीक अभिलेख</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">सुपरीवेक्षक स्वीकृति</p>
                  <p className="mt-0.5 text-blue-200">सुरक्षित भूमिका-आधारित समीक्षा</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right sign-in column */}
          <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center bg-white">
            <div className="flex items-center gap-2 text-[#1e3a8a]">
              <ShieldCheck className="w-5 h-5" />
              <span className="text-sm font-semibold">सुरक्षित प्रणाली प्रवेश</span>
            </div>

            <h3 className="mt-3 text-xl font-bold text-slate-900">
              आफ्नो खातामा प्रवेश गर्नुहोस्
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              कर्मचारी वा सुपरीवेक्षक पोर्टलमा प्रवेश गर्न आधिकारिक Google खाता प्रयोग गरी प्रमाणीकरण
              गर्नुहोस्।
            </p>

            {authError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              className="mt-6 w-full flex items-center justify-center gap-3 px-5 py-3 bg-[#1e3a8a] hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              Google खाताबाट लग-इन गर्नुहोस्
            </button>

            <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
              <p>प्रत्येक कर्मचारीको विवरण सम्बन्धित कर्मचारी र तोकिएको सुपरीवेक्षकको लागि मात्र गोप्य रहन्छ।</p>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-3.5 px-6 text-center text-xs text-slate-200 bg-slate-950/70 border-t border-white/10">
        राष्ट्रिय सतर्कता केन्द्र, सिंहदरबार, काठमाडौं · आजको मिति: {todayBs}
      </footer>
    </div>
  );
};
