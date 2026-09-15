import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { isFieldPartnerRole } from "@/lib/roles";
import ProtectedRoute from "@/components/ProtectedRoute";
import DashboardLayout from "@/components/DashboardLayout";
import Index from "./pages/Index";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import Orders from "./pages/Orders";
import Inventory from "./pages/Inventory";
import Payments from "./pages/Payments";
import Unauthorized from "./pages/Unauthorized";
import NotFound from "./pages/NotFound";
import Reports from "./pages/Reports";
import Products from "./pages/Products";
import Deliveries from "./pages/Deliveries";
import Settings from "./pages/Settings";
import Documents from "./pages/Documents";
import Profile from "./pages/Profile";
import UserSettings from "./pages/UserSettings";
import NotificationsPage from "./pages/Notifications";
import Activity from "./pages/Activity";
import Assistant from "./pages/Assistant";
import Subscriptions from "./pages/Subscriptions";
import ShopsTracking from "./pages/ShopsTracking";

const queryClient = new QueryClient();

const SettingsPage = () => {
  const { user } = useAuth();
  if (isFieldPartnerRole(user?.role)) return <UserSettings />;
  return <Settings />;
};

const ProfilePage = () => {
  const { user } = useAuth();
  if (isFieldPartnerRole(user?.role)) return <UserSettings />;
  return <Profile />;
};

import ModuleGuard from "@/components/ModuleGuard";

// Redirect authenticated users away from auth pages
const AuthRedirect = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

const DashboardRoute = ({ children, moduleKey, moduleName }: { children: React.ReactNode; moduleKey?: string; moduleName?: string }) => (
  <ProtectedRoute>
    <DashboardLayout>
      <ModuleGuard moduleKey={moduleKey} moduleName={moduleName}>
        {children}
      </ModuleGuard>
    </DashboardLayout>
  </ProtectedRoute>
);

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/login" element={<AuthRedirect><Login /></AuthRedirect>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/dashboard" element={<DashboardRoute moduleKey="dashboard" moduleName="Tableau de bord"><Dashboard /></DashboardRoute>} />
      <Route path="/dashboard/orders" element={<DashboardRoute moduleKey="orders" moduleName="Commandes"><Orders /></DashboardRoute>} />
      <Route path="/dashboard/inventory" element={<DashboardRoute moduleKey="inventory" moduleName="Stocks"><Inventory /></DashboardRoute>} />
      <Route path="/dashboard/users" element={<Navigate to="/dashboard/settings" replace />} />
      <Route path="/dashboard/payments" element={<DashboardRoute moduleKey="payments" moduleName="Paiements"><Payments /></DashboardRoute>} />
      <Route path="/dashboard/countries" element={<Navigate to="/dashboard/settings" replace />} />
      <Route path="/dashboard/reports" element={<DashboardRoute moduleKey="reports" moduleName="Rapports"><Reports /></DashboardRoute>} />
      <Route path="/dashboard/products" element={<DashboardRoute moduleKey="products" moduleName="Produits"><Products /></DashboardRoute>} />
      <Route path="/dashboard/deliveries" element={<DashboardRoute moduleKey="deliveries" moduleName="Livraisons"><Deliveries /></DashboardRoute>} />
      <Route path="/dashboard/documents" element={<DashboardRoute moduleKey="documents" moduleName="Documents"><Documents /></DashboardRoute>} />
      <Route path="/dashboard/profile" element={<DashboardRoute><ProfilePage /></DashboardRoute>} />
      <Route path="/dashboard/notifications" element={<DashboardRoute><NotificationsPage /></DashboardRoute>} />
      <Route path="/dashboard/activity" element={<DashboardRoute moduleKey="activity" moduleName="Historique"><Activity /></DashboardRoute>} />
      <Route path="/dashboard/assistant" element={<DashboardRoute moduleKey="assistant" moduleName="Assistant IA"><Assistant /></DashboardRoute>} />
      <Route path="/dashboard/subscriptions" element={<DashboardRoute moduleKey="subscriptions" moduleName="Abonnements"><Subscriptions /></DashboardRoute>} />
      <Route path="/dashboard/shops" element={<DashboardRoute moduleKey="shops" moduleName="Suivi Boutiques"><ShopsTracking /></DashboardRoute>} />
      <Route path="/dashboard/boutiques" element={<Navigate to="/dashboard/shops" replace />} />
      <Route path="/dashboard/settings" element={<DashboardRoute moduleKey="settings" moduleName="Paramètres"><SettingsPage /></DashboardRoute>} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
