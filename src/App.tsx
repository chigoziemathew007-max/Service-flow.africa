/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/Toast';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPage } from './pages/AdminPage';
import { PublicBookingPage } from './pages/PublicBookingPage';
import { HelpCentrePage } from './pages/HelpCentrePage';
import { PricingPage } from './pages/PricingPage';
import { CategoryPage } from './pages/CategoryPage';

function AppRouter() {
  const { route, authReady, workspaceLoading, user, business } = useApp();

  // Public unauthenticated routes (zero auth flicker, SEO friendly)
  if (route.startsWith('/book/')) {
    const slug = route.replace('/book/', '').split('/')[0];
    return <PublicBookingPage slug={slug} />;
  }

  if (route.startsWith('/categories/')) {
    const slug = route.replace('/categories/', '').split('/')[0];
    return <CategoryPage slug={slug} />;
  }

  if (route === '/pricing') {
    return <PricingPage />;
  }

  if (route === '/help') {
    return <HelpCentrePage />;
  }

  if (route === '/' || route === '') {
    return <LandingPage />;
  }

  if (!authReady || (user && workspaceLoading)) {
    return (
      <div className="min-h-screen bg-[#f7f9f8] flex flex-col items-center justify-center gap-3 text-sm text-[#52605b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#047857]" />
        <span>Loading ServiceFlow Africa...</span>
      </div>
    );
  }

  if (route === '/auth') {
    if (user) {
      return business ? <DashboardPage /> : <OnboardingPage />;
    }
    return <AuthPage />;
  }

  if (!user) {
    return <AuthPage />;
  }

  if (route === '/admin') {
    return <AdminPage />;
  }

  if (route === '/onboarding' || !business) {
    return <OnboardingPage />;
  }

  return <DashboardPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}
