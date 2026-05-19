import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import { RequireUser } from "@/components/RequireUser";
import { RequireAdmin } from "@/components/RequireAdmin";

import Landing from "@/pages/landing";
import Login from "@/pages/login";
import StartTrial from "@/pages/start-trial";
import AdminLogin from "@/pages/admin/login";

import AppLayout from "@/pages/app/layout";
import Generate from "@/pages/app/generate";
import ContentProfile from "@/pages/app/content-profile";
import History from "@/pages/app/history";
import Account from "@/pages/app/account";

import AdminIndex from "@/pages/admin/index";

import Spike from "@/pages/spike";

import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      <Route path="/start-trial" component={StartTrial} />
      <Route path="/admin/login" component={AdminLogin} />
      <Route path="/spike" component={Spike} />

      <Route path="/app" nest>
        <RequireUser>
          <AppLayout>
            <Switch>
              <Route path="/" component={Generate} />
              <Route path="/content-profile" component={ContentProfile} />
              <Route path="/history" component={History} />
              <Route path="/account" component={Account} />
              <Route component={NotFound} />
            </Switch>
          </AppLayout>
        </RequireUser>
      </Route>

      <Route path="/admin" nest>
        <RequireAdmin>
          <Switch>
            <Route path="/" component={AdminIndex} />
            <Route component={NotFound} />
          </Switch>
        </RequireAdmin>
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL?.replace(/\/$/, "")}>
          <AppRouter />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
