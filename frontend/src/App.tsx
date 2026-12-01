import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, Link, useLocation } from 'react-router-dom';
import { authApi, type CurrentUser } from './api';
import { AuthContext, useCurrentUser } from './auth';
import SetupPage from './pages/SetupPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ServersPage from './pages/ServersPage';
import ServerPage from './pages/ServerPage';
import SubscriptionsPage from './pages/SubscriptionsPage';
import MyClientsPage from './pages/MyClientsPage';
import UsersPage from './pages/UsersPage';
import AuditPage from './pages/AuditPage';
import DiskPage from './pages/DiskPage';
import ClientsPage from './pages/ClientsPage';
import ThemeSelect from './ThemeSelect';
import './App.css';
import './workspace.css';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  user: CurrentUser;
}

function Sidebar({ isOpen, onClose, user }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = user.role === 'admin';

  const logout = async () => {
    try { await authApi.logout(); } catch { /* ignore */ }
    navigate('/login');
    onClose?.();
  };

  return (
    <aside className={`sidebar${isOpen ? ' sidebar-open' : ''}`}>
      <div className="sidebar-logo">
        <span className="brand-mark" aria-hidden="true">A</span>
        <div className="logo-text">Amnezia<span>VPN Panel</span></div>
      </div>
      <nav className="sidebar-nav" aria-label="Основная навигация">
        <div className="nav-section">
          <div className="nav-section-label">Управление</div>
          {isAdmin ? (
            <>
              <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`} onClick={onClose}
                aria-current={location.pathname === '/' ? 'page' : undefined}
                title="Общая картина: серверы, клиенты, трафик и предупреждения">
                <span className="icon" aria-hidden="true">▦</span> Сводка
              </Link>
              <Link to="/clients" className={`nav-link ${location.pathname === '/clients' ? 'active' : ''}`} onClick={onClose}
                aria-current={location.pathname === '/clients' ? 'page' : undefined}>
                <span className="icon" aria-hidden="true">≡</span> Клиенты
              </Link>
              <Link to="/servers" className={`nav-link ${location.pathname.startsWith('/server') ? 'active' : ''}`} onClick={onClose}
                title="Список VPS: добавить сервер, поставить протоколы, завести клиентов">
                <span className="icon">⊡</span> Серверы
              </Link>
              <Link to="/subscriptions" className={`nav-link ${location.pathname === '/subscriptions' ? 'active' : ''}`} onClick={onClose}
                title="Ссылки-подписки для клиентских приложений и шаблон их содержимого">
                <span className="icon" aria-hidden="true">⌁</span> Подписки
              </Link>
              <Link to="/users" className={`nav-link ${location.pathname === '/users' ? 'active' : ''}`} onClick={onClose}
                title="Пользователи панели: роли, пароли, доступ к протоколам">
                <span className="icon" aria-hidden="true">◎</span> Пользователи
              </Link>
              <Link to="/disk" className={`nav-link ${location.pathname === '/disk' ? 'active' : ''}`} onClick={onClose}
                title="Что занимает место на VPS и очистка по пунктам">
                <span className="icon" aria-hidden="true">▤</span> Диск
              </Link>
              <Link to="/audit" className={`nav-link ${location.pathname === '/audit' ? 'active' : ''}`} onClick={onClose}
                title="Журнал действий: кто что менял, включая неудачные попытки входа">
                <span className="icon" aria-hidden="true">≣</span> Журнал
              </Link>
            </>
          ) : (
            <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`} onClick={onClose}
              title="Ваши VPN-клиенты: конфиги, QR-коды и статистика">
              <span className="icon">⬡</span> Мои клиенты
            </Link>
          )}
        </div>
      </nav>
      <div className="sidebar-bottom">
        <div className="workspace-profile">
          <span className="profile-avatar" aria-hidden="true">{user.username.slice(0, 1).toLocaleUpperCase()}</span>
          <div><strong>{user.username}</strong><small>{isAdmin ? 'Администратор' : 'Пользователь'}</small></div>
        </div>
        <ThemeSelect />
        <button className="logout-btn" onClick={logout}>Выйти</button>
      </div>
    </aside>
  );
}

type AuthState = 'checking' | 'ok' | 'no';

interface PrivateLayoutProps {
  children: ReactNode;
  /** Страница только для админов: обычного юзера уводим на его домашнюю. */
  adminOnly?: boolean;
}

function PrivateLayout({ children, adminOnly }: PrivateLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>('checking');
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    authApi.me()
      .then(r => { setUser(r.data); setAuthState('ok'); })
      .catch(() => setAuthState('no'));
  }, []);

  if (authState === 'no') return <Navigate to="/login" />;
  if (authState === 'checking' || !user) return null;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <AuthContext.Provider value={user}>
      <div className="app">
        {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} user={user} />
        <main className="main">
          <div className="mobile-topbar">
            <button className="hamburger" aria-label="Открыть меню" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)}>☰</button>
            <span>Amnezia</span>
          </div>
          {children}
        </main>
      </div>
    </AuthContext.Provider>
  );
}

// Домашняя страница зависит от роли: админу — серверы, пользователю — его клиенты.
// Рендерится внутри PrivateLayout, поэтому пользователь здесь уже загружен.
function HomePage() {
  const user = useCurrentUser();
  return user.role === 'admin' ? <DashboardPage /> : <MyClientsPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<PrivateLayout><HomePage /></PrivateLayout>} />
        <Route path="/clients" element={<PrivateLayout adminOnly><ClientsPage /></PrivateLayout>} />
        <Route path="/servers" element={<PrivateLayout adminOnly><ServersPage /></PrivateLayout>} />
        <Route path="/server/:id" element={<PrivateLayout adminOnly><ServerPage /></PrivateLayout>} />
        <Route path="/subscriptions" element={<PrivateLayout adminOnly><SubscriptionsPage /></PrivateLayout>} />
        <Route path="/users" element={<PrivateLayout adminOnly><UsersPage /></PrivateLayout>} />
        <Route path="/disk" element={<PrivateLayout adminOnly><DiskPage /></PrivateLayout>} />
        <Route path="/audit" element={<PrivateLayout adminOnly><AuditPage /></PrivateLayout>} />
      </Routes>
    </BrowserRouter>
  );
}
