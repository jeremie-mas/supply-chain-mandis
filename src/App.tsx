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

// Redirect authenticated users away from auth pages
const AuthRedirect = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

const DashboardRoute = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute>
    <DashboardLayout>{children}</DashboardLayout>
  </ProtectedRoute>
);

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/login" element={<AuthRedirect><Login /></AuthRedirect>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/dashboard" element={<DashboardRoute><Dashboard /></DashboardRoute>} />
      <Route path="/dashboard/orders" element={<DashboardRoute><Orders /></DashboardRoute>} />
      <Route path="/dashboard/inventory" element={<DashboardRoute><Inventory /></DashboardRoute>} />
      <Route path="/dashboard/users" element={<Navigate to="/dashboard/settings" replace />} />
      <Route path="/dashboard/payments" element={<DashboardRoute><Payments /></DashboardRoute>} />
      <Route path="/dashboard/countries" element={<Navigate to="/dashboard/settings" replace />} />
      <Route path="/dashboard/reports" element={<DashboardRoute><Reports /></DashboardRoute>} />
      <Route path="/dashboard/products" element={<DashboardRoute><Products /></DashboardRoute>} />
      <Route path="/dashboard/deliveries" element={<DashboardRoute><Deliveries /></DashboardRoute>} />
      <Route path="/dashboard/documents" element={<DashboardRoute><Documents /></DashboardRoute>} />
      <Route path="/dashboard/profile" element={<DashboardRoute><ProfilePage /></DashboardRoute>} />
      <Route path="/dashboard/notifications" element={<DashboardRoute><NotificationsPage /></DashboardRoute>} />
      <Route path="/dashboard/activity" element={<DashboardRoute><Activity /></DashboardRoute>} />
      <Route path="/dashboard/assistant" element={<DashboardRoute><Assistant /></DashboardRoute>} />
      <Route path="/dashboard/subscriptions" element={<DashboardRoute><Subscriptions /></DashboardRoute>} />
      <Route path="/dashboard/shops" element={<DashboardRoute><ShopsTracking /></DashboardRoute>} />
      <Route path="/dashboard/boutiques" element={<Navigate to="/dashboard/shops" replace />} />
      <Route path="/dashboard/settings" element={<DashboardRoute><SettingsPage /></DashboardRoute>} />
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
