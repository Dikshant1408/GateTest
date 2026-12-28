import React, { useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';
import { Calculator, FileSpreadsheet, ShieldCheck, Timer } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-sm">
        <div className="lg:col-span-5 relative bg-slate-900 min-h-[260px] lg:min-h-[580px]">
          {!imgError ? (
            <img
              src="/src/assets/images/gate_exam_hall_1798442890640.jpg"
              alt="Modern university computer-based examination hall"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1A4F8B] to-[#0F243F]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-transparent flex flex-col justify-end p-8 text-white">
            <p className="text-xs font-mono tracking-wider text-slate-300 mb-2">
              CS / IT Computer-Based Examination
            </p>
            <h2 className="text-2xl font-semibold leading-tight text-balance">
              Built for authentic GATE preparation and disciplined scoring.
            </h2>
            <p className="text-sm text-slate-200 mt-3 leading-relaxed">
              65 questions, 100 marks, 180 minutes, exact MCQ/MSQ/NAT evaluation, and automated PDF question ingestion.
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between">
          <div>
            <div className="text-sm font-semibold tracking-tight text-[#1A4F8B] mb-8">
              GATE CS CBT Platform
            </div>

            <h1 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
              Sign in to begin your examination session
            </h1>
            <p className="text-[15px] text-slate-600 mt-3 leading-relaxed max-w-xl">
              Connecting your Google account saves your attempt history, subject-wise analytics, and allows administrators to upload and read GATE PDF papers directly from Google Drive.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 mt-8 pt-8 border-t border-slate-200">
              <div className="flex gap-3">
                <Timer className="w-5 h-5 text-[#1A4F8B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Server-Synced Timer</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    3-hour countdown synchronized with server deadline and auto-submission.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <Calculator className="w-5 h-5 text-[#1A4F8B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Virtual Calculator</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Floating scientific keypad with trig, log, powers, and memory registers.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <ShieldCheck className="w-5 h-5 text-[#1A4F8B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Full-Screen Integrity</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Strict and Standard violation policies with automatic submission.
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <FileSpreadsheet className="w-5 h-5 text-[#1A4F8B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Drive PDF Ingestion</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Upload PDFs to Google Drive for structured question extraction and review.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-200">
            {notice && (
              <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
                {notice}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Connecting Google Account…' : 'Sign in with Google'}
                className="w-full sm:w-auto"
              />
              <span className="text-xs text-slate-500">
                Uses Google Drive only with your explicit permission.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
