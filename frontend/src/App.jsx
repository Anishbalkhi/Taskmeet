import { MotionConfig } from "framer-motion";
import AppRoutes from "./routes/AppRoutes";
import { AuthProvider } from "./context/AuthContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { RoleProvider } from "./context/RoleContext";
import { NotificationProvider } from "./context/NotificationContext";
import { FeedbackProvider } from "./components/common/Feedback";

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <FeedbackProvider>
        <AuthProvider>
          <WorkspaceProvider>
            <NotificationProvider>
              <RoleProvider>
                <AppRoutes />
              </RoleProvider>
            </NotificationProvider>
          </WorkspaceProvider>
        </AuthProvider>
      </FeedbackProvider>
    </MotionConfig>
  );
}

export default App;
