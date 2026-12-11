import { useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Login from "../pages/Login";
import Register from "../pages/Register";
import Home from "../pages/Home";
import ForgotPassword from "../pages/ForgotPassword";
import ResetPassword from "../pages/ResetPassword";
import VerifyEmail from "../pages/VerifyEmail";
import VerifyInfo from "../pages/VerifyInfo";
import UserHome from "../pages/UserHome";
import TeamHome from "../pages/TeamHome";
import CreateWorkspace from "../pages/CreateWorkspace";
import WorkspaceSettings from "../pages/Workspace";
import Profile from "../pages/Profile";
import Notifications from "../pages/Notifications";
import Meetings from "../pages/Meetings";
import MeetingDetail from "../pages/MeetingDetail";
import ProtectedRoute from "../components/layout/ProtectedRoute";
import MainLayout from "../components/layout/MainLayout";
import NotFound from "../pages/NotFound";
import Privacy from "../pages/Privacy";

// New pages start at the top instead of keeping the previous page's scroll position
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AppRoutes = () => {
  return (
    <>
    <ScrollToTop />
    <Routes>

      <Route path="/" element={<Home />} />
      <Route path="/privacy" element={<Privacy />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-info" element={<VerifyInfo />} />
      <Route path="/verify-email" element={<VerifyEmail />} />

      <Route
        path="/dashboard"
        element={<ProtectedRoute><MainLayout /></ProtectedRoute>}
      >
        <Route index element={<UserHome />} />
        <Route path="home" element={<UserHome />} />
        <Route path="team" element={<TeamHome />} />
        <Route path="workspace" element={<WorkspaceSettings />} />
        <Route path="profile" element={<Profile />} />
        <Route path="create-workspace" element={<CreateWorkspace />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="meetings" element={<Meetings />} />
        <Route path="meetings/:meetingId" element={<MeetingDetail />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
    </>
  );
};

export default AppRoutes;
