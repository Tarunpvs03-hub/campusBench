import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssessmentsPage } from './pages/AssessmentsPage';
import { AttemptResultPage } from './pages/AttemptResultPage';
import { DashboardPage } from './pages/DashboardPage';
import { DrivesPage } from './pages/DrivesPage';
import { LoginPage } from './pages/LoginPage';
import { OaRunnerPage } from './pages/OaRunnerPage';
import { ProctoringPage } from './pages/ProctoringPage';
import { QuestionBankPage } from './pages/QuestionBankPage';
import { RegisterPage } from './pages/RegisterPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Loading CampusBench...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/drives"
            element={
              <ProtectedRoute>
                <DrivesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assessments"
            element={
              <ProtectedRoute>
                <AssessmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/question-bank"
            element={
              <ProtectedRoute>
                <QuestionBankPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/oa/:assessmentId"
            element={
              <ProtectedRoute>
                <OaRunnerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attempts/:attemptId"
            element={
              <ProtectedRoute>
                <OaRunnerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attempts/:attemptId/result"
            element={
              <ProtectedRoute>
                <AttemptResultPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/proctoring"
            element={
              <ProtectedRoute>
                <ProctoringPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedRoute>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
