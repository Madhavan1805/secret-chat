import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useInRouterContext, useLocation } from 'react-router-dom';
import Login from './Login';
import Register from './Register';
import ForgotPassword from './ForgotPassword';
import Home from './Home';
const Reels = React.lazy(() => import('./Reels'));
const Kandy = React.lazy(() => import('./Kandy'));
import ChatView from './ChatView';
import CallManager from './CallManager';
import GlobalEvents from './GlobalEvents';
import UpdateGate from './UpdateGate';
import { getToken } from './config';
import LockGate from './LockGate';
import { DownloadPage } from './GetApp';
import Splash from './Splash';
import OfflineScreen from './OfflineScreen';
import MaintenanceGate from './MaintenanceGate';

// every page change plays a short enter animation (a fresh element per path; it only fades and slides in)
function RouteFx({ children }) {
  const { pathname } = useLocation();
  return <div key={pathname} className="route-fx">{children}</div>;
}

// pages that need a logged-in user: no token -> back to the login page
function RequireAuth({ children }) {
  return getToken() ? children : <Navigate to="/" replace />;
}

export default function App() {
  // If main.jsx already wraps <App /> in a router, don't add a second one.
  const alreadyInRouter = useInRouterContext();
  const Shell = alreadyInRouter ? React.Fragment : BrowserRouter;
  const [splash, setSplash] = React.useState(() => { try { return !sessionStorage.getItem('chatzy_splash'); } catch (e) { return true; } });
  const doneSplash = React.useCallback(() => { try { sessionStorage.setItem('chatzy_splash', '1'); } catch (e) { /* ignore */ } setSplash(false); }, []);

  return (
    <Shell>
      {splash && <Splash onDone={doneSplash} />}
      <OfflineScreen />
      <UpdateGate />
      <MaintenanceGate />
      <LockGate>
      <CallManager />
      <GlobalEvents />
      <RouteFx><Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/download" element={<DownloadPage />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/home" element={<RequireAuth><Home /></RequireAuth>} />
        <Route path="/reels" element={<RequireAuth><React.Suspense fallback={<div style={{ minHeight: '100vh', background: '#000' }} />}><Reels /></React.Suspense></RequireAuth>} />
        <Route path="/kandy" element={<RequireAuth><React.Suspense fallback={<div style={{ minHeight: '100vh' }} />}><Kandy /></React.Suspense></RequireAuth>} />
        <Route path="/chat/:contactName" element={<RequireAuth><ChatView /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></RouteFx>
      </LockGate>
    </Shell>
  );
}
