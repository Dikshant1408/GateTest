import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { authFetch, logOut, signInWithGoogle, subscribeAuth } from './lib/firebase.ts';
import type { UserProfile } from './lib/types.ts';
import { SignedOutLanding } from './components/SignedOutLanding.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { PracticePage } from './pages/PracticePage.tsx';
import { QuestionBankPage } from './pages/QuestionBankPage.tsx';
import { ExamInstructionsPage } from './pages/ExamInstructionsPage.tsx';
import { ExamInterfacePage } from './pages/ExamInterfacePage.tsx';
import { ResultsPage } from './pages/ResultsPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const syncProfile = async () => {
    const res = await authFetch('/api/me');
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not load user profile');
    }
    const data = await res.json();
    setProfile(data.user as UserProfile);
  };

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (firebaseUser) => {
      if (firebaseUser) {
        try {
          await syncProfile();
        } catch (err) {
          console.error('Profile sync failed:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setIsCheckingAuth(false);
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle(true);
      await syncProfile();
    } catch (err) {
      console.error('Sign in failed:', err);
      setAuthNotice(
        err instanceof Error && err.message.includes('popup')
          ? 'Sign-in pop-up was closed or blocked. Allow pop-ups and try again.'
          : 'Unable to complete Google sign-in. Please try again.',
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setProfile(null);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading GATE CS CBT Platform…</div>
      </div>
    );
  }

  if (!profile) {
    return (
      <SignedOutLanding
        onSignIn={() => void handleSignIn()}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Full-screen distraction-free examination routes */}
        <Route
          path="/exams/:examId/instructions"
          element={<ExamInstructionsPage user={profile} />}
        />
        <Route
          path="/attempts/:attemptId"
          element={<ExamInterfacePage user={profile} />}
        />

        {/* Standard Platform Shell routes */}
        <Route
          path="/"
          element={
            <AppShell user={profile} onSignOut={() => void handleSignOut()}>
              <DashboardPage />
            </AppShell>
          }
        />
        <Route
          path="/practice"
          element={
            <AppShell user={profile} onSignOut={() => void handleSignOut()}>
              <PracticePage />
            </AppShell>
          }
        />
        <Route
          path="/questions"
          element={
            <AppShell user={profile} onSignOut={() => void handleSignOut()}>
              <QuestionBankPage user={profile} />
            </AppShell>
          }
        />
        <Route
          path="/results/:attemptId"
          element={
            <AppShell user={profile} onSignOut={() => void handleSignOut()}>
              <ResultsPage />
            </AppShell>
          }
        />
        <Route
          path="/admin"
          element={
            <AppShell user={profile} onSignOut={() => void handleSignOut()}>
              <AdminPage user={profile} />
            </AppShell>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
