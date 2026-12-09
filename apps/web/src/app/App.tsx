import { createBrowserRouter, RouterProvider } from "react-router";
import { AgentDeskPage } from "../features/agent-desk/AgentDeskPage.tsx";
import { AuditPage } from "../features/audit/AuditPage.tsx";
import { ConfigPage } from "../features/config/ConfigPage.tsx";
import { CreateAgentPage } from "../features/create-agent/CreateAgentPage.tsx";
import { EditAgentPage } from "../features/create-agent/EditAgentPage.tsx";
import { FlowPage } from "../features/flow/FlowPage.tsx";
import { HomePage } from "../features/home/HomePage.tsx";
import { MapPage } from "../features/map/MapPage.tsx";
import { OnboardingPage } from "../features/onboarding/OnboardingPage.tsx";
import { RosterPage } from "../features/roster/RosterPage.tsx";
import { WorkspaceProvider } from "../shared/state/workspace.tsx";
import { ToastProvider } from "../shared/ui/Toast.tsx";
import { Layout } from "./Layout.tsx";

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/agentes", element: <RosterPage /> },
      { path: "/agentes/novo", element: <CreateAgentPage /> },
      { path: "/agentes/:id", element: <AgentDeskPage /> },
      { path: "/agentes/:id/editar", element: <EditAgentPage /> },
      { path: "/mapa", element: <MapPage /> },
      { path: "/fluxos", element: <FlowPage /> },
      { path: "/audit", element: <AuditPage /> },
      { path: "/config", element: <ConfigPage /> },
    ],
  },
  { path: "/onboarding", element: <OnboardingPage /> },
]);

export function App() {
  return (
    <ToastProvider>
      <WorkspaceProvider>
        <RouterProvider router={router} />
      </WorkspaceProvider>
    </ToastProvider>
  );
}
