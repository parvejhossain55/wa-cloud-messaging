import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest, createEventStream, getToken, setToken } from './lib/api.js';
import AppShell from './components/layout/AppShell.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import QrModal from './components/QrModal.jsx';
import Toast from './components/ui/Toast.jsx';
import Overview from './pages/Overview.jsx';
import Devices from './pages/Devices.jsx';
import SingleSend from './pages/SingleSend.jsx';
import Campaigns from './pages/Campaigns.jsx';
import Automation from './pages/Automation.jsx';
import Logs from './pages/Logs.jsx';
import Billing from './pages/Billing.jsx';
import ApiDocs from './pages/ApiDocs.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [billing, setBilling] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [apiError, setApiError] = useState('');
  const [sseConnected, setSseConnected] = useState(false);
  const [page, setPage] = useState('overview');
  const [devices, setDevices] = useState([]);
  const [qrMap, setQrMap] = useState({});
  const [qrDevice, setQrDevice] = useState(null);
  const [campaignEvent, setCampaignEvent] = useState(null);
  const [messageEvent, setMessageEvent] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((cur) => (cur?.message === message ? null : cur));
    }, 4200);
  }, []);

  const refreshBilling = useCallback(async () => {
    try {
      const data = await apiRequest('/api/billing/subscription');
      setBilling(data);
    } catch {
      // ignore background quota refresh error
    }
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      const data = await apiRequest('/api/devices');
      setDevices(data.devices || []);
      setApiError('');
    } catch (err) {
      if (err.status === 401) {
        setToken('');
        setUser(null);
      } else {
        setApiError(err.message);
      }
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setAuthChecked(true);
      return;
    }
    apiRequest('/api/auth/me')
      .then((d) => {
        setUser(d.user);
        setBilling(d.billing);
      })
      .catch(() => setToken(''))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadDevices();

    const es = createEventStream({
      ready: () => setSseConnected(true),
      'device:qr': ({ deviceId, qrDataUrl }) => {
        setQrMap((prev) => ({ ...prev, [deviceId]: qrDataUrl }));
      },
      'device:status': ({ deviceId, status, phone }) => {
        setDevices((prev) =>
          prev.map((d) =>
            d.id === deviceId ? { ...d, status, phone: phone ?? d.phone } : d,
          ),
        );
        if (status === 'connected') {
          setQrMap((prev) => {
            const next = { ...prev };
            delete next[deviceId];
            return next;
          });
        }
      },
      'campaign:update': (camp) => {
        setCampaignEvent(camp);
      },
      'message:incoming': (msg) => {
        setMessageEvent({ ...msg, _ts: Date.now() });
      },
      'message:update': (msg) => {
        setMessageEvent({ ...msg, _ts: Date.now() });
      },
    });

    if (es) {
      es.onerror = () => setSseConnected(false);
    }

    return () => {
      setSseConnected(false);
      es?.close();
    };
  }, [user, loadDevices]);

  async function handleConnectAndOpenQr(device) {
    try {
      if (device.status === 'disconnected') {
        await apiRequest(`/api/devices/${device.id}/connect`, { method: 'POST' });
        loadDevices();
      }
      setQrDevice(device);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setBilling(null);
    setDevices([]);
    setSseConnected(false);
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500 dark:text-zinc-400">
          <span className="h-4 w-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          Loading WA Cloud...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onSuccess={({ user: u, billing: b }) => {
          setUser(u);
          setBilling(b);
          setPage('overview');
        }}
      />
    );
  }

  const activeQrDevice = qrDevice
    ? devices.find((d) => d.id === qrDevice.id) || qrDevice
    : null;

  return (
    <>
      <AppShell
        user={user}
        billing={billing}
        devices={devices}
        page={page}
        onNavigate={setPage}
        onLogout={handleLogout}
        sseConnected={sseConnected}
        apiError={apiError}
      >
        {page === 'overview' && (
          <Overview
            user={user}
            devices={devices}
            billing={billing}
            onNavigate={setPage}
            onOpenQr={handleConnectAndOpenQr}
          />
        )}
        {page === 'devices' && (
          <Devices
            devices={devices}
            billing={billing}
            onReload={() => {
              loadDevices();
              refreshBilling();
            }}
            onOpenQr={(d) => setQrDevice(d)}
            onNavigate={setPage}
            notify={notify}
          />
        )}
        {page === 'single' && (
          <SingleSend devices={devices} onSent={refreshBilling} notify={notify} />
        )}
        {page === 'campaigns' && (
          <Campaigns
            devices={devices}
            campaignEvent={campaignEvent}
            onChanged={refreshBilling}
            notify={notify}
          />
        )}
        {page === 'automation' && (
          <Automation devices={devices} onChanged={refreshBilling} notify={notify} />
        )}
        {page === 'logs' && (
          <Logs devices={devices} messageEvent={messageEvent} notify={notify} />
        )}
        {page === 'billing' && (
          <Billing billing={billing} onUpdated={setBilling} notify={notify} />
        )}
        {page === 'api' && <ApiDocs devices={devices} notify={notify} />}
        {page === 'admin' && user.role === 'admin' && <Admin notify={notify} />}
      </AppShell>

      <QrModal
        device={activeQrDevice}
        liveQr={activeQrDevice ? qrMap[activeQrDevice.id] : null}
        liveStatus={activeQrDevice?.status}
        onClose={() => setQrDevice(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
