import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import Layout from './components/Layout/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Properties from './pages/Properties';
import Contracts from './pages/Contracts';
import Financial from './pages/Financial';
import Maintenance from './pages/Maintenance';
import Tenants from './pages/Tenants';
import ActivityLog from './pages/ActivityLog';
import Changelog from './pages/Changelog';
import Settings from './pages/Settings';
import NotificationSettings from './pages/NotificationSettings';
import Landlords from './pages/Landlords';

function ProtectedApp() {
  const { isAuthed, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-400 text-sm">載入 Google API 中...</p>
      </div>
    );
  }

  if (!isAuthed) return <Login />;

  return (
    <AppProvider>
      <Layout>
        <Routes>
          <Route path="/"            element={<Dashboard />} />
          <Route path="/properties"  element={<Properties />} />
          <Route path="/contracts"   element={<Contracts />} />
          <Route path="/financial"   element={<Financial />} />
          <Route path="/maintenance" element={<Maintenance />} />
          <Route path="/tenants"      element={<Tenants />} />
          <Route path="/activity-log" element={<ActivityLog />} />
          <Route path="/changelog"    element={<Changelog />} />
          <Route path="/landlords"      element={<Landlords />} />
          <Route path="/master-leases"  element={<Navigate to="/contracts" replace />} />
          <Route path="/settings"       element={<Settings />} />
          <Route path="/notifications"  element={<NotificationSettings />} />
          <Route path="*"             element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </AppProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProtectedApp />
      </AuthProvider>
    </BrowserRouter>
  );
}
