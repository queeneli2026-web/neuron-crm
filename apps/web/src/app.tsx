import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { LoginPage } from './pages/login';
import { SignupPage } from './pages/signup';
import { ForgotPasswordPage } from './pages/forgot-password';
import { ResetPasswordPage } from './pages/reset-password';
import { AppShell } from './pages/app/shell';
import { DashboardPage } from './pages/app/dashboard';
import { PlaceholderPage } from './pages/app/placeholder';
import { Loader } from './components/loader';

export function App() {
  const { status, loadMe } = useAuth();
  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/app"
        element={
          status === 'ready' ? <AppShell /> : status === 'unauthenticated' ? <Navigate to="/login" /> : <Loader />
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="contacts" element={<PlaceholderPage title="Contacts" />} />
        <Route path="companies" element={<PlaceholderPage title="Companies" />} />
        <Route path="deals" element={<PlaceholderPage title="Deals" />} />
        <Route path="activities" element={<PlaceholderPage title="Activities" />} />
        <Route path="settings" element={<PlaceholderPage title="Settings" />} />
      </Route>

      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
