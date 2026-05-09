import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import DeviceList from './pages/DeviceList';
import DeviceDetail from './pages/DeviceDetail';
import Topology from './pages/Topology';
import ConnectedTopology from './pages/ConnectedTopology';
import Monitor from './pages/Monitor';
import Settings from './pages/Settings';
import AdminOrganizations from './pages/AdminOrganizations';
import UserProfile from './pages/UserProfile';
import LogsPage from './pages/LogsPage';
import SimulationLab from './pages/SimulationLab';
import ErrorBoundary from './components/ErrorBoundary';

const App: React.FC = () => {
  return (
    <Router>
      <ErrorBoundary>
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/devices" element={<DeviceList />} />
            <Route path="/devices/:id" element={<DeviceDetail />} />
            <Route path="/topology" element={<Topology />} />
            <Route path="/topology/:deviceId/connected" element={<ConnectedTopology />} />
            <Route path="/monitor" element={<Monitor />} />
            <Route path="/logs" element={<LogsPage />} />
            <Route path="/logs/:deviceId" element={<LogsPage />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/simulation" element={<SimulationLab />} />
            <Route path="/admin/organizations" element={<AdminOrganizations />} />
            <Route path="/profile" element={<UserProfile />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </Router>
  );
};

export default App;
