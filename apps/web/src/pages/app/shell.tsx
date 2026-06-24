import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@neuroncrm/ui';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api';
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  Activity,
  Settings,
  LogOut,
} from './icons';

const NAV = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/contacts', label: 'Contacts', icon: Users },
  { to: '/app/companies', label: 'Companies', icon: Building2 },
  { to: '/app/deals', label: 'Deals', icon: Briefcase },
  { to: '/app/activities', label: 'Activities', icon: Activity },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { me, clear } = useAuth();
  const navigate = useNavigate();

  async function onLogout() {
    await api.logout();
    clear();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex h-screen w-full overflow-hidden">
      <aside className="hidden w-60 flex-col border-r bg-card md:flex">
        <div className="flex h-14 items-center border-b px-4">
          <span className="text-lg font-semibold tracking-tight">NeuronCRM</span>
        </div>
        <nav className="flex-1 space-y-1 p-2">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-card px-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              {me?.workspace.name ?? 'Workspace'}
            </span>
            <span>·</span>
            <span>{me?.role}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">{me?.user.email}</span>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              <LogOut className="mr-1 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-auto bg-muted/30 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
