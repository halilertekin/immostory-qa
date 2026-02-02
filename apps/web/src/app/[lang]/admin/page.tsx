'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { adminApi } from '@/lib/api';
import { toast } from 'sonner';

// Types
interface User {
  id: string;
  email: string;
  role: string;
  createdAt: string;
  lastLoginAt?: string;
  _count?: {
    jobs?: number;
    listings?: number;
    videos?: number;
  };
}

interface Stats {
  totalUsers: number;
  totalAgents: number;
  totalJobs: number;
  totalVideos: number;
  totalCost: number;
  activeUsers: number;
  jobsThisMonth: number;
  costThisMonth: number;
}

interface JobCost {
  id: string;
  userId: string;
  user: { email: string };
  status: string;
  duration: number;
  estimatedCost: number;
  actualCost?: number;
  createdAt: string;
  completedAt?: string;
}

interface ContentItem {
  id: string;
  type: 'job' | 'listing' | 'video';
  userId: string;
  user: { email: string };
  title?: string;
  sourceUrl?: string;
  status?: string;
  createdAt: string;
  thumbnailUrl?: string;
  videoUrl?: string;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const { locale } = useLanguage();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'agents' | 'content' | 'costs' | 'health'>('overview');
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [agents, setAgents] = useState<User[]>([]);
  const [jobCosts, setJobCosts] = useState<JobCost[]>([]);
  const [content, setContent] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedTabs, setLoadedTabs] = useState<Set<string>>(new Set(['overview']));
  const [tabLoading, setTabLoading] = useState(false);

  // User creation form
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'user' | 'agent'>('user');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  // Pagination
  const [usersPage, setUsersPage] = useState(1);
  const [agentsPage, setAgentsPage] = useState(1);
  const [contentPage, setContentPage] = useState(1);
  const [costsPage, setCostsPage] = useState(1);
  const ITEMS_PER_PAGE = 10;

  // Search/filter
  const [userSearch, setUserSearch] = useState('');
  const [contentTypeFilter, setContentTypeFilter] = useState<'all' | 'jobs' | 'listings' | 'videos'>('all');
  const [costFilter, setCostFilter] = useState<'all' | 'completed' | 'pending' | 'failed'>('all');

  // Load stats initially (overview tab)
  const loadStats = useCallback(async () => {
    try {
      const statsRes = await adminApi.getStats();
      setStats(statsRes);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
      toast.error('Failed to load dashboard stats');
    }
  }, []);

  // Load tab-specific data lazily
  const loadTabData = useCallback(async (tab: string) => {
    if (loadedTabs.has(tab)) return;
    setTabLoading(true);

    try {
      switch (tab) {
        case 'users': {
          const usersRes = await adminApi.getUsers({ role: 'user' });
          setUsers(usersRes.data);
          break;
        }
        case 'agents': {
          const agentsRes = await adminApi.getUsers({ role: 'agent' });
          setAgents(agentsRes.data);
          break;
        }
        case 'costs': {
          const costsRes = await adminApi.getCosts({ limit: 100 });
          setJobCosts(costsRes.data);
          break;
        }
        case 'content': {
          const [jobsRes, listingsRes] = await Promise.all([
            adminApi.getAllJobs({ limit: 50 }),
            adminApi.getAllListings({ limit: 50 }),
          ]);
          const allContent: ContentItem[] = [
            ...jobsRes.data.map((job: { id: string; userId: string; user: { email: string }; listingUrl?: string; status?: string; createdAt: string }) => ({
              id: job.id,
              type: 'job' as const,
              userId: job.userId,
              user: job.user,
              title: job.listingUrl || 'Job',
              sourceUrl: job.listingUrl,
              status: job.status,
              createdAt: job.createdAt,
            })),
            ...listingsRes.data.map((listing: { id: string; userId: string; user: { email: string }; title?: string; sourceUrl?: string; status?: string; createdAt: string }) => ({
              id: listing.id,
              type: 'listing' as const,
              userId: listing.userId,
              user: listing.user,
              title: listing.title,
              sourceUrl: listing.sourceUrl,
              status: listing.status,
              createdAt: listing.createdAt,
            })),
          ];
          setContent(allContent.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
          break;
        }
        // 'health' tab handles its own data loading
      }
      setLoadedTabs(prev => new Set([...prev, tab]));
    } catch (error) {
      console.error(`Failed to load ${tab} data:`, error);
      toast.error(`Failed to load ${tab} data`);
    } finally {
      setTabLoading(false);
    }
  }, [loadedTabs]);

  // Refresh all data (for manual refresh button)
  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadedTabs(new Set(['overview']));
    try {
      await loadStats();
      // Reload current tab data if not overview
      if (activeTab !== 'overview' && activeTab !== 'health') {
        await loadTabData(activeTab);
      }
    } finally {
      setLoading(false);
    }
  }, [loadStats, loadTabData, activeTab]);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'superadmin')) {
      router.push(`/${locale}/dashboard`);
      return;
    }

    if (user?.role === 'superadmin') {
      loadStats().finally(() => setLoading(false));
    }
  }, [user, authLoading, locale, router, loadStats]);

  // Load tab data when tab changes
  useEffect(() => {
    if (user?.role === 'superadmin' && activeTab !== 'overview' && activeTab !== 'health') {
      loadTabData(activeTab);
    }
  }, [activeTab, user, loadTabData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail || !newUserPassword) return;

    setCreatingUser(true);
    try {
      await adminApi.createUser({
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
      });

      setNewUserEmail('');
      setNewUserPassword('');
      toast.success('User created successfully');
      // Reload users tab data
      setLoadedTabs(prev => {
        const updated = new Set(prev);
        updated.delete('users');
        updated.delete('agents');
        return updated;
      });
      loadTabData(newUserRole === 'user' ? 'users' : 'agents');
      loadStats();
    } catch (error) {
      console.error('Failed to create user:', error);
      toast.error('Failed to create user');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateRole = async (userId: string, role: string) => {
    try {
      await adminApi.updateUserRole(userId, role);
      toast.success('User role updated successfully');
      // Reload both users and agents tabs
      setLoadedTabs(prev => {
        const updated = new Set(prev);
        updated.delete('users');
        updated.delete('agents');
        return updated;
      });
      loadTabData(activeTab);
      loadStats();
    } catch (error) {
      console.error('Failed to update role:', error);
      toast.error('Failed to update role');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user?')) return;

    try {
      await adminApi.deleteUser(userId);
      toast.success('User deleted successfully');
      // Reload both users and agents tabs
      setLoadedTabs(prev => {
        const updated = new Set(prev);
        updated.delete('users');
        updated.delete('agents');
        return updated;
      });
      loadTabData(activeTab);
      loadStats();
    } catch (error) {
      console.error('Failed to delete user:', error);
      toast.error('Failed to delete user');
    }
  };

  // Filtered data
  const filteredUsers = useMemo(() =>
    users.filter(u => u.email.toLowerCase().includes(userSearch.toLowerCase())),
    [users, userSearch]
  );

  const filteredAgents = useMemo(() =>
    agents.filter(a => a.email.toLowerCase().includes(userSearch.toLowerCase())),
    [agents, userSearch]
  );

  const filteredCosts = useMemo(() => {
    if (costFilter === 'all') return jobCosts;
    return jobCosts.filter(j => j.status === costFilter);
  }, [jobCosts, costFilter]);

  const filteredContent = useMemo(() => {
    let filtered = content;
    if (contentTypeFilter !== 'all') {
      const typeMap: Record<typeof contentTypeFilter, 'job' | 'listing' | 'video'> = {
        all: 'job',
        jobs: 'job',
        listings: 'listing',
        videos: 'video',
      };
      filtered = content.filter(c => c.type === typeMap[contentTypeFilter]);
    }
    return filtered;
  }, [content, contentTypeFilter]);

  // Paginated data
  const paginatedUsers = useMemo(() =>
    filteredUsers.slice((usersPage - 1) * ITEMS_PER_PAGE, usersPage * ITEMS_PER_PAGE),
    [filteredUsers, usersPage]
  );

  const paginatedAgents = useMemo(() =>
    filteredAgents.slice((agentsPage - 1) * ITEMS_PER_PAGE, agentsPage * ITEMS_PER_PAGE),
    [filteredAgents, agentsPage]
  );

  const paginatedCosts = useMemo(() =>
    filteredCosts.slice((costsPage - 1) * ITEMS_PER_PAGE, costsPage * ITEMS_PER_PAGE),
    [filteredCosts, costsPage]
  );

  const paginatedContent = useMemo(() =>
    filteredContent.slice((contentPage - 1) * ITEMS_PER_PAGE, contentPage * ITEMS_PER_PAGE),
    [filteredContent, contentPage]
  );

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--neutral-50)]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-[var(--brand-500)] border-t-transparent mx-auto mb-4"></div>
          <p className="text-[var(--text-secondary)]">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--neutral-50)]">
        <p className="text-[var(--text-secondary)]">Unable to load admin data</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--neutral-50)]">
      {/* Header */}
      <div className="bg-gradient-to-r from-[var(--brand-900)] to-[var(--brand-950)] text-white py-8 px-4 sm:px-6 lg:px-8 shadow-lg">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
                <span className="text-4xl">⚡</span>
                Superadmin Dashboard
              </h1>
              <p className="text-[var(--neutral-300)]">Manage users, content, and platform analytics</p>
            </div>
            <button
              onClick={fetchData}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg transition-colors flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            title="Total Users"
            value={stats.totalUsers}
            icon="👥"
            change={`${stats.activeUsers} active this month`}
            trend="+12%"
            color="blue"
          />
          <StatCard
            title="Total Agents"
            value={stats.totalAgents}
            icon="🤖"
            trend="+5%"
            color="purple"
          />
          <StatCard
            title="Video Jobs"
            value={stats.totalJobs}
            icon="🎬"
            change={`${stats.jobsThisMonth} this month`}
            trend="+18%"
            color="green"
          />
          <StatCard
            title="Total Cost"
            value={`€${stats.totalCost.toFixed(2)}`}
            icon="💰"
            change={`€${stats.costThisMonth.toFixed(2)} this month`}
            trend="+8%"
            color="orange"
          />
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-[var(--border)] sticky top-16 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-2 overflow-x-auto">
            {[
              { key: 'overview', label: 'Overview', icon: '📊' },
              { key: 'users', label: 'Users', icon: '👤' },
              { key: 'agents', label: 'Agents', icon: '🤖' },
              { key: 'content', label: 'Content', icon: '📁' },
              { key: 'costs', label: 'Costs', icon: '💳' },
              { key: 'health', label: 'System Health', icon: '🏥' },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as 'overview' | 'users' | 'agents' | 'content' | 'costs' | 'health')}
                className={`px-6 py-4 font-medium whitespace-nowrap transition-all border-b-2 ${
                  activeTab === tab.key
                    ? 'border-[var(--brand-500)] text-[var(--brand-500)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--foreground)] hover:border-[var(--neutral-200)]'
                }`}
              >
                <span className="mr-2">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {tabLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-[var(--brand-500)] border-t-transparent"></div>
          </div>
        )}
        {activeTab === 'overview' && stats && <OverviewTab stats={stats} setActiveTab={setActiveTab} />}

        {activeTab === 'users' && (
          <UsersTab
            users={paginatedUsers}
            total={filteredUsers.length}
            page={usersPage}
            setPage={setUsersPage}
            search={userSearch}
            setSearch={setUserSearch}
            onCreateUser={handleCreateUser}
            onUpdateRole={handleUpdateRole}
            onDelete={handleDeleteUser}
            creatingUser={creatingUser}
            newUserEmail={newUserEmail}
            setNewUserEmail={setNewUserEmail}
            newUserPassword={newUserPassword}
            setNewUserPassword={setNewUserPassword}
            newUserRole={newUserRole}
            setNewUserRole={setNewUserRole}
          />
        )}

        {activeTab === 'agents' && (
          <AgentsTab
            agents={paginatedAgents}
            total={filteredAgents.length}
            page={agentsPage}
            setPage={setAgentsPage}
            search={userSearch}
            setSearch={setUserSearch}
            onUpdateRole={handleUpdateRole}
            onDelete={handleDeleteUser}
          />
        )}

        {activeTab === 'content' && (
          <ContentTab
            content={paginatedContent}
            total={filteredContent.length}
            page={contentPage}
            setPage={setContentPage}
            filter={contentTypeFilter}
            setFilter={setContentTypeFilter}
          />
        )}

        {activeTab === 'costs' && (
          <CostsTab
            costs={paginatedCosts}
            total={filteredCosts.length}
            page={costsPage}
            setPage={setCostsPage}
            filter={costFilter}
            setFilter={setCostFilter}
            stats={stats}
          />
        )}

        {activeTab === 'health' && (
          <HealthTab />
        )}
      </div>
    </div>
  );
}

// Stat Card Component
function StatCard({
  title,
  value,
  icon,
  change,
  trend,
  color
}: {
  title: string;
  value: string | number;
  icon: string;
  change?: string;
  trend?: string;
  color: 'blue' | 'purple' | 'green' | 'orange';
}) {
  const colorClasses = {
    blue: 'from-blue-500 to-blue-600',
    purple: 'from-purple-500 to-purple-600',
    green: 'from-green-500 to-green-600',
    orange: 'from-orange-500 to-orange-600',
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${colorClasses[color]} flex items-center justify-center text-2xl shadow-lg`}>
          {icon}
        </div>
        {trend && (
          <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">
            {trend}
          </span>
        )}
      </div>
      <div className="mt-4">
        <div className="text-3xl font-bold text-[var(--brand-900)]">{value}</div>
        <div className="text-sm text-[var(--text-secondary)] mt-1">{title}</div>
        {change && <div className="text-xs text-[var(--brand-500)] mt-2">{change}</div>}
      </div>
    </div>
  );
}

// Overview Tab
function OverviewTab({ stats: _stats, setActiveTab }: {
  stats: Stats;
  setActiveTab: (tab: 'overview' | 'users' | 'agents' | 'content' | 'costs' | 'health') => void;
}) {
  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <ActionButton
            icon="➕"
            title="Add User"
            description="Create new user or agent"
            onClick={() => setActiveTab('users')}
          />
          <ActionButton
            icon="📊"
            title="View Content"
            description="Browse all platform content"
            onClick={() => setActiveTab('content')}
          />
          <ActionButton
            icon="💰"
            title="Cost Analysis"
            description="View detailed cost breakdown"
            onClick={() => setActiveTab('costs')}
          />
          <ActionButton
            icon="🤖"
            title="Manage Agents"
            description="View and manage agent accounts"
            onClick={() => setActiveTab('agents')}
          />
        </div>
      </div>

      {/* Activity Chart Placeholder */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h2 className="text-lg font-semibold mb-4">Monthly Activity</h2>
        <div className="grid grid-cols-7 gap-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
            <div key={day} className="text-center">
              <div className="text-xs text-[var(--text-secondary)] mb-2">{day}</div>
              <div className="space-y-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-8 rounded bg-gradient-to-t from-[var(--brand-500)] to-[var(--brand-400)] opacity-80"
                    style={{ height: `${20 + Math.random() * 60}px` }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h2 className="text-lg font-semibold mb-4">Platform Health</h2>
        <div className="space-y-4">
          <HealthBar label="API Response Time" value={85} status="good" />
          <HealthBar label="Database Performance" value={92} status="good" />
          <HealthBar label="Storage Usage" value={45} status="good" />
          <HealthBar label="Video Processing Queue" value={23} status="warning" />
        </div>
      </div>
    </div>
  );
}

// Action Button
function ActionButton({
  icon,
  title,
  description,
  onClick
}: {
  icon: string;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="p-4 border border-[var(--border)] rounded-xl hover:border-[var(--brand-500)] hover:shadow-md transition-all text-left group"
    >
      <div className="text-3xl mb-3 group-hover:scale-110 transition-transform">{icon}</div>
      <div className="font-medium text-[var(--foreground)]">{title}</div>
      <div className="text-sm text-[var(--text-secondary)] mt-1">{description}</div>
    </button>
  );
}

// Health Bar
function HealthBar({
  label,
  value,
  status
}: {
  label: string;
  value: number;
  status: 'good' | 'warning' | 'error';
}) {
  const colors = {
    good: 'bg-green-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
  };

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="text-[var(--foreground)]">{label}</span>
        <span className={`font-medium ${status === 'good' ? 'text-green-600' : status === 'warning' ? 'text-yellow-600' : 'text-red-600'}`}>
          {value}%
        </span>
      </div>
      <div className="h-2 bg-[var(--neutral-100)] rounded-full overflow-hidden">
        <div
          className={`h-full ${colors[status]} transition-all duration-500`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

// Users Tab
function UsersTab({
  users,
  total,
  page,
  setPage,
  search,
  setSearch,
  onCreateUser,
  onUpdateRole,
  onDelete,
  creatingUser,
  newUserEmail,
  setNewUserEmail,
  newUserPassword,
  setNewUserPassword,
  newUserRole,
  setNewUserRole,
}: {
  users: User[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  search: string;
  setSearch: (s: string) => void;
  onCreateUser: (e: React.FormEvent) => void;
  onUpdateRole: (id: string, role: string) => void;
  onDelete: (id: string) => void;
  creatingUser: boolean;
  newUserEmail: string;
  setNewUserEmail: (s: string) => void;
  newUserPassword: string;
  setNewUserPassword: (s: string) => void;
  newUserRole: 'user' | 'agent';
  setNewUserRole: (r: 'user' | 'agent') => void;
}) {
  return (
    <div className="space-y-6">
      {/* Add User Form */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h2 className="text-lg font-semibold mb-4">Add New User</h2>
        <form onSubmit={onCreateUser} className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <input
            type="email"
            placeholder="Email address"
            value={newUserEmail}
            onChange={(e) => setNewUserEmail(e.target.value)}
            className="px-4 py-2.5 border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-500)] focus:border-transparent"
            required
          />
          <select
            value={newUserRole}
            onChange={(e) => setNewUserRole(e.target.value as 'user' | 'agent')}
            className="px-4 py-2.5 border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-500)] focus:border-transparent"
          >
            <option value="user">User</option>
            <option value="agent">Agent</option>
          </select>
          <input
            type="password"
            placeholder="Password"
            value={newUserPassword}
            onChange={(e) => setNewUserPassword(e.target.value)}
            className="px-4 py-2.5 border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-500)] focus:border-transparent"
            required
          />
          <button
            type="submit"
            disabled={creatingUser}
            className="bg-gradient-to-r from-[var(--brand-500)] to-[var(--brand-600)] text-white px-6 py-2.5 rounded-lg hover:from-[var(--brand-600)] hover:to-[var(--brand-700)] disabled:opacity-50 transition-all font-medium shadow-lg shadow-[var(--brand-500)]/20"
          >
            {creatingUser ? 'Creating...' : 'Add User'}
          </button>
        </form>
      </div>

      {/* Users List */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] overflow-hidden">
        <div className="p-6 border-b border-[var(--border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-lg font-semibold">Users ({total})</h2>
          <input
            type="search"
            placeholder="Search users..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="px-4 py-2 border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-500)] focus:border-transparent w-full sm:w-64"
          />
        </div>

        {/* Table Header - Desktop */}
        <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-3 bg-[var(--neutral-50)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
          <div className="col-span-4">User</div>
          <div className="col-span-2">Jobs</div>
          <div className="col-span-2">Videos</div>
          <div className="col-span-2">Joined</div>
          <div className="col-span-2">Actions</div>
        </div>

        {/* Users List */}
        <div className="divide-y divide-[var(--border)]">
          {users.map((userItem) => (
            <div key={userItem.id} className="p-6 hover:bg-[var(--neutral-50)] transition-colors">
              {/* Mobile View */}
              <div className="md:hidden space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-[var(--foreground)]">{userItem.email}</div>
                    <div className="text-xs text-[var(--text-secondary)] capitalize">{userItem.role}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onUpdateRole(userItem.id, 'agent')}
                      className="text-xs px-3 py-1 bg-[var(--brand-50)] text-[var(--brand-600)] rounded-lg hover:bg-[var(--brand-100)] transition-colors"
                    >
                      Make Agent
                    </button>
                    <button
                      onClick={() => onDelete(userItem.id)}
                      className="text-xs px-3 py-1 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">{userItem._count?.jobs || 0} jobs • {userItem._count?.videos || 0} videos</span>
                  <span className="text-[var(--text-secondary)]">{new Date(userItem.createdAt).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Desktop View */}
              <div className="hidden md:grid md:grid-cols-12 gap-4 items-center">
                <div className="col-span-4">
                  <div className="font-medium text-[var(--foreground)]">{userItem.email}</div>
                  <div className="text-xs text-[var(--text-secondary)] capitalize">{userItem.role}</div>
                </div>
                <div className="col-span-2 text-sm">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                    {userItem._count?.jobs || 0} jobs
                  </span>
                </div>
                <div className="col-span-2 text-sm">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                    {userItem._count?.videos || 0} videos
                  </span>
                </div>
                <div className="col-span-2 text-sm text-[var(--text-secondary)]">
                  {new Date(userItem.createdAt).toLocaleDateString()}
                </div>
                <div className="col-span-2 flex gap-2">
                  <button
                    onClick={() => onUpdateRole(userItem.id, 'agent')}
                    className="text-sm px-3 py-1.5 bg-[var(--brand-50)] text-[var(--brand-600)] rounded-lg hover:bg-[var(--brand-100)] transition-colors"
                  >
                    Agent
                  </button>
                  <button
                    onClick={() => onDelete(userItem.id)}
                    className="text-sm px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {total > 10 && (
          <div className="p-4 border-t border-[var(--border)] flex justify-center">
            <Pagination page={page} total={total} setPage={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}

// Agents Tab
function AgentsTab({
  agents,
  total,
  page,
  setPage,
  search,
  setSearch,
  onUpdateRole,
  onDelete,
}: {
  agents: User[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  search: string;
  setSearch: (s: string) => void;
  onUpdateRole: (id: string, role: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] overflow-hidden">
        <div className="p-6 border-b border-[var(--border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-lg font-semibold">Agents ({total})</h2>
          <input
            type="search"
            placeholder="Search agents..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="px-4 py-2 border border-[var(--border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-500)] focus:border-transparent w-full sm:w-64"
          />
        </div>

        {/* Table Header */}
        <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-3 bg-[var(--neutral-50)] text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
          <div className="col-span-3">Agent</div>
          <div className="col-span-2">Total Jobs</div>
          <div className="col-span-2">Videos</div>
          <div className="col-span-2">Joined</div>
          <div className="col-span-3">Actions</div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {agents.map((agent) => (
            <div key={agent.id} className="p-6 hover:bg-[var(--neutral-50)] transition-colors">
              {/* Mobile */}
              <div className="md:hidden space-y-3">
                <div className="flex justify-between items-start">
                  <div className="font-medium text-[var(--foreground)]">{agent.email}</div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onUpdateRole(agent.id, 'user')}
                      className="text-xs px-3 py-1 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition-colors"
                    >
                      Demote
                    </button>
                    <button
                      onClick={() => onDelete(agent.id)}
                      className="text-xs px-3 py-1 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="text-sm text-[var(--text-secondary)]">
                  {agent._count?.jobs || 0} jobs • {agent._count?.videos || 0} videos • {new Date(agent.createdAt).toLocaleDateString()}
                </div>
              </div>

              {/* Desktop */}
              <div className="hidden md:grid md:grid-cols-12 gap-4 items-center">
                <div className="col-span-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center text-white font-semibold">
                      {(agent.email || 'U')[0].toUpperCase()}
                    </div>
                    <div className="font-medium text-[var(--foreground)]">{agent.email}</div>
                  </div>
                </div>
                <div className="col-span-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                    {agent._count?.jobs || 0} jobs
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700">
                    {agent._count?.videos || 0} videos
                  </span>
                </div>
                <div className="col-span-2 text-sm text-[var(--text-secondary)]">
                  {new Date(agent.createdAt).toLocaleDateString()}
                </div>
                <div className="col-span-3 flex gap-2">
                  <button
                    onClick={() => onUpdateRole(agent.id, 'user')}
                    className="text-sm px-3 py-1.5 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition-colors"
                  >
                    Demote
                  </button>
                  <button
                    onClick={() => onDelete(agent.id)}
                    className="text-sm px-3 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {total > 10 && (
          <div className="p-4 border-t border-[var(--border)] flex justify-center">
            <Pagination page={page} total={total} setPage={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}

// Content Tab
function ContentTab({
  content,
  total,
  page,
  setPage,
  filter,
  setFilter,
}: {
  content: ContentItem[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  filter: 'all' | 'jobs' | 'listings' | 'videos';
  setFilter: React.Dispatch<React.SetStateAction<'all' | 'jobs' | 'listings' | 'videos'>>;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] overflow-hidden">
        <div className="p-6 border-b border-[var(--border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-lg font-semibold">Content Library ({total})</h2>
          <div className="flex gap-2">
            {(['all', 'jobs', 'listings', 'videos'] as const).map((type) => (
              <button
                key={type}
                onClick={() => { setFilter(type); setPage(1); }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filter === type
                    ? 'bg-[var(--brand-500)] text-white'
                    : 'bg-[var(--neutral-100)] text-[var(--text-secondary)] hover:bg-[var(--neutral-200)]'
                }`}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
          {content.map((item) => (
            <ContentCard key={item.id} item={item} />
          ))}
        </div>

        {total > 9 && (
          <div className="p-4 border-t border-[var(--border)] flex justify-center">
            <Pagination page={page} total={total} setPage={setPage} pageSize={9} />
          </div>
        )}
      </div>
    </div>
  );
}

// Content Card
function ContentCard({ item }: { item: ContentItem }) {
  const typeColors = {
    job: 'from-blue-500 to-blue-600',
    listing: 'from-green-500 to-green-600',
    video: 'from-purple-500 to-purple-600',
  };

  const typeIcons = {
    job: '🎬',
    listing: '🏠',
    video: '🎥',
  };

  return (
    <div className="border border-[var(--border)] rounded-xl p-4 hover:shadow-md transition-shadow bg-white">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${typeColors[item.type]} flex items-center justify-center text-white text-lg`}>
          {typeIcons[item.type]}
        </div>
        <span className="text-xs px-2 py-1 rounded-full bg-[var(--neutral-100)] text-[var(--text-secondary)] capitalize">
          {item.type}
        </span>
      </div>
      <h3 className="font-medium text-[var(--foreground)] mb-2 line-clamp-2">
        {item.title || item.sourceUrl || 'Untitled'}
      </h3>
      <div className="text-sm text-[var(--text-secondary)] mb-3">
        {item.user?.email}
      </div>
      {item.status && (
        <div className="mb-3">
          <span className={`text-xs px-2 py-1 rounded-full ${
            item.status === 'completed' ? 'bg-green-50 text-green-700' :
            item.status === 'pending' ? 'bg-yellow-50 text-yellow-700' :
            item.status === 'failed' ? 'bg-red-50 text-red-700' :
            'bg-gray-50 text-gray-700'
          }`}>
            {item.status}
          </span>
        </div>
      )}
      <div className="text-xs text-[var(--text-secondary)]">
        {new Date(item.createdAt).toLocaleDateString()}
      </div>
    </div>
  );
}

// Costs Tab
function CostsTab({
  costs,
  total,
  page,
  setPage,
  filter,
  setFilter,
  stats,
}: {
  costs: JobCost[];
  total: number;
  page: number;
  setPage: (p: number) => void;
  filter: 'all' | 'completed' | 'pending' | 'failed';
  setFilter: React.Dispatch<React.SetStateAction<'all' | 'completed' | 'pending' | 'failed'>>;
  stats: Stats;
}) {
  const totalFilteredCost = costs.reduce((sum, job) => sum + (job.actualCost || job.estimatedCost), 0);
  const avgCost = costs.length > 0 ? totalFilteredCost / costs.length : 0;

  return (
    <div className="space-y-6">
      {/* Cost Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-[var(--brand-500)] to-[var(--brand-600)] rounded-xl p-6 text-white shadow-lg">
          <div className="text-sm opacity-80 mb-1">Total Cost</div>
          <div className="text-3xl font-bold">€{stats.totalCost.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-xl p-6 border border-[var(--border)] shadow-sm">
          <div className="text-sm text-[var(--text-secondary)] mb-1">This Month</div>
          <div className="text-2xl font-bold text-[var(--brand-900)]">€{stats.costThisMonth.toFixed(2)}</div>
        </div>
        <div className="bg-white rounded-xl p-6 border border-[var(--border)] shadow-sm">
          <div className="text-sm text-[var(--text-secondary)] mb-1">Avg per Job</div>
          <div className="text-2xl font-bold text-[var(--brand-900)]">€{avgCost.toFixed(2)}</div>
        </div>
      </div>

      {/* Cost Breakdown */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] overflow-hidden">
        <div className="p-6 border-b border-[var(--border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <h2 className="text-lg font-semibold">Job Cost Breakdown</h2>
          <div className="flex gap-2">
            {(['all', 'completed', 'pending', 'failed'] as const).map((status) => (
              <button
                key={status}
                onClick={() => { setFilter(status); setPage(1); }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  filter === status
                    ? 'bg-[var(--brand-500)] text-white'
                    : 'bg-[var(--neutral-100)] text-[var(--text-secondary)] hover:bg-[var(--neutral-200)]'
                }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[var(--neutral-50)]">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">User</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Duration</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Est. Cost</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Actual Cost</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {costs.map((job) => (
                <tr key={job.id} className="hover:bg-[var(--neutral-50)] transition-colors">
                  <td className="px-6 py-4 text-sm text-[var(--foreground)]">{job.user?.email || 'Unknown'}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="px-6 py-4 text-sm text-[var(--text-secondary)]">{job.duration}s</td>
                  <td className="px-6 py-4 text-sm font-medium text-[var(--foreground)]">€{job.estimatedCost.toFixed(2)}</td>
                  <td className="px-6 py-4 text-sm text-[var(--text-secondary)]">
                    {job.actualCost ? `€${job.actualCost.toFixed(2)}` : '-'}
                  </td>
                  <td className="px-6 py-4 text-sm text-[var(--text-secondary)]">
                    {new Date(job.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[var(--border)]">
          {costs.map((job) => (
            <div key={job.id} className="p-4 space-y-2">
              <div className="flex justify-between items-start">
                <div className="font-medium text-[var(--foreground)]">{job.user?.email || 'Unknown'}</div>
                <StatusBadge status={job.status} />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[var(--text-secondary)]">{job.duration}s • €{job.estimatedCost.toFixed(2)}</span>
                <span className="text-[var(--text-secondary)]">{new Date(job.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
        </div>

        {total > 10 && (
          <div className="p-4 border-t border-[var(--border)] flex justify-center">
            <Pagination page={page} total={total} setPage={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}

// Status Badge
function StatusBadge({ status }: { status: string }) {
  const styles = {
    completed: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-700',
    failed: 'bg-red-100 text-red-700',
    processing: 'bg-blue-100 text-blue-700',
  };

  const style = styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-700';

  return (
    <span className={`px-2.5 py-1 text-xs font-medium rounded-full capitalize ${style}`}>
      {status}
    </span>
  );
}

// Pagination Component
function Pagination({
  page,
  total,
  setPage,
  pageSize = 10
}: {
  page: number;
  total: number;
  setPage: (p: number) => void;
  pageSize?: number;
}) {
  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setPage(Math.max(1, page - 1))}
        disabled={page === 1}
        className="px-3 py-2 border border-[var(--border)] rounded-lg hover:bg-[var(--neutral-50)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        Previous
      </button>
      <span className="px-4 py-2 text-sm text-[var(--text-secondary)]">
        Page {page} of {totalPages}
      </span>
      <button
        onClick={() => setPage(Math.min(totalPages, page + 1))}
        disabled={page === totalPages}
        className="px-3 py-2 border border-[var(--border)] rounded-lg hover:bg-[var(--neutral-50)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        Next
      </button>
    </div>
  );
}

// Health Tab Component
interface HealthMetrics {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  activeJobs: number;
  averageGenerationTimeMs: number;
  successRate: number;
  failureRate: number;
  averageStageDurations: {
    scraping: number;
    story: number;
    tts: number;
    subtitles: number;
    render: number;
  };
  errorsByType: Record<string, number>;
  averageRetries: number;
  healthSummary?: string;
  recentAlerts?: Array<{
    timestamp: Date;
    message: string;
    level: 'info' | 'warn' | 'error';
  }>;
  circuitBreakerState?: string;
  circuitBreakerFailures?: number;
}

function HealthTab() {
  const [metrics, setMetrics] = useState<HealthMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchHealthMetrics = async () => {
    try {
      const response = await fetch('/api/v1/jobs/admin/health', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setMetrics(data);
      } else {
        console.error('Failed to fetch health metrics');
      }
    } catch (error) {
      console.error('Error fetching health metrics:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const triggerHealthCheck = async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/v1/jobs/admin/health/check', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        },
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Health check result:', result);
        await fetchHealthMetrics();
      }
    } catch (error) {
      console.error('Error triggering health check:', error);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHealthMetrics();

    if (autoRefresh) {
      const interval = setInterval(fetchHealthMetrics, 30000); // Refresh every 30s
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  if (loading || !metrics) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[var(--brand-500)] border-t-transparent"></div>
      </div>
    );
  }

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  const getHealthStatus = (successRate: number, failureRate: number, avgTime: number) => {
    if (successRate >= 90 && avgTime < 90000) return 'good';
    if (successRate >= 75 && avgTime < 120000) return 'warning';
    return 'error';
  };

  const healthStatus = getHealthStatus(
    metrics.successRate,
    metrics.failureRate,
    metrics.averageGenerationTimeMs
  );

  const topErrors = Object.entries(metrics.errorsByType || {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[var(--foreground)] mb-2">System Health Monitor</h2>
          <p className="text-[var(--text-secondary)]">Real-time job processing metrics and system status</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded"
            />
            Auto-refresh (30s)
          </label>
          <button
            onClick={fetchHealthMetrics}
            disabled={refreshing}
            className="px-4 py-2 bg-white border border-[var(--border)] rounded-lg hover:bg-[var(--neutral-50)] disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            <svg className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
          <button
            onClick={triggerHealthCheck}
            disabled={refreshing}
            className="px-4 py-2 bg-gradient-to-r from-[var(--brand-500)] to-[var(--brand-600)] text-white rounded-lg hover:from-[var(--brand-600)] hover:to-[var(--brand-700)] disabled:opacity-50 transition-all flex items-center gap-2 shadow-lg"
          >
            <svg className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Run Health Check
          </button>
        </div>
      </div>

      {/* Overall Health Status */}
      <div className={`bg-white rounded-xl shadow-sm border-2 p-6 ${
        healthStatus === 'good' ? 'border-green-500' :
        healthStatus === 'warning' ? 'border-yellow-500' :
        'border-red-500'
      }`}>
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl ${
            healthStatus === 'good' ? 'bg-green-100' :
            healthStatus === 'warning' ? 'bg-yellow-100' :
            'bg-red-100'
          }`}>
            {healthStatus === 'good' ? '✅' : healthStatus === 'warning' ? '⚠️' : '❌'}
          </div>
          <div className="flex-1">
            <h3 className={`text-xl font-bold mb-1 ${
              healthStatus === 'good' ? 'text-green-700' :
              healthStatus === 'warning' ? 'text-yellow-700' :
              'text-red-700'
            }`}>
              System Status: {healthStatus === 'good' ? 'Healthy' : healthStatus === 'warning' ? 'Warning' : 'Critical'}
            </h3>
            <p className="text-[var(--text-secondary)]">
              {metrics.healthSummary || 'All systems operational'}
            </p>
          </div>
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Success Rate"
          value={`${metrics.successRate.toFixed(1)}%`}
          icon="✓"
          color={metrics.successRate >= 90 ? 'green' : metrics.successRate >= 75 ? 'yellow' : 'red'}
        />
        <MetricCard
          title="Failure Rate"
          value={`${metrics.failureRate.toFixed(1)}%`}
          icon="✗"
          color={metrics.failureRate <= 10 ? 'green' : metrics.failureRate <= 25 ? 'yellow' : 'red'}
        />
        <MetricCard
          title="Avg Generation Time"
          value={formatDuration(metrics.averageGenerationTimeMs)}
          icon="⏱️"
          color={metrics.averageGenerationTimeMs < 60000 ? 'green' : metrics.averageGenerationTimeMs < 120000 ? 'yellow' : 'red'}
        />
        <MetricCard
          title="Circuit Breaker"
          value={metrics.circuitBreakerState === 'closed' ? 'Closed' : 'Open'}
          icon="🔌"
          color={metrics.circuitBreakerState === 'closed' ? 'green' : 'red'}
        />
      </div>

      {/* Job Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-6 text-white shadow-lg">
          <div className="text-sm opacity-80 mb-1">Total Jobs</div>
          <div className="text-3xl font-bold">{metrics.totalJobs}</div>
          <div className="mt-2 text-sm opacity-80">{metrics.activeJobs} active</div>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-6 text-white shadow-lg">
          <div className="text-sm opacity-80 mb-1">Completed</div>
          <div className="text-3xl font-bold">{metrics.completedJobs}</div>
          <div className="mt-2 text-sm opacity-80">{((metrics.completedJobs / metrics.totalJobs) * 100).toFixed(1)}% completion rate</div>
        </div>
        <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-xl p-6 text-white shadow-lg">
          <div className="text-sm opacity-80 mb-1">Failed</div>
          <div className="text-3xl font-bold">{metrics.failedJobs}</div>
          <div className="mt-2 text-sm opacity-80">{metrics.averageRetries.toFixed(1)} avg retries</div>
        </div>
      </div>

      {/* Pipeline Stage Timings */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h3 className="text-lg font-semibold mb-4">Pipeline Stage Durations</h3>
        <div className="space-y-4">
          <TimingBar
            label="Scraping"
            value={metrics.averageStageDurations.scraping}
            total={metrics.averageGenerationTimeMs}
          />
          <TimingBar
            label="Story Generation"
            value={metrics.averageStageDurations.story}
            total={metrics.averageGenerationTimeMs}
          />
          <TimingBar
            label="Text-to-Speech"
            value={metrics.averageStageDurations.tts}
            total={metrics.averageGenerationTimeMs}
          />
          <TimingBar
            label="Subtitles"
            value={metrics.averageStageDurations.subtitles}
            total={metrics.averageGenerationTimeMs}
          />
          <TimingBar
            label="Video Rendering"
            value={metrics.averageStageDurations.render}
            total={metrics.averageGenerationTimeMs}
          />
        </div>
      </div>

      {/* Error Analysis */}
      <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
        <h3 className="text-lg font-semibold mb-4">Error Analysis</h3>
        {topErrors.length > 0 ? (
          <div className="space-y-3">
            {topErrors.map(([errorType, count]) => (
              <div key={errorType} className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-red-500"></div>
                    <span className="text-sm font-medium text-[var(--foreground)] capitalize">{errorType.replace(/_/g, ' ')}</span>
                  </div>
                </div>
                <div className="text-sm font-semibold text-[var(--text-secondary)]">{count} occurrences</div>
                <div className="w-32 h-2 bg-[var(--neutral-100)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-all"
                    style={{ width: `${(count / metrics.totalJobs) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[var(--text-secondary)] text-center py-8">No errors recorded</p>
        )}
      </div>

      {/* Recent Alerts */}
      {metrics.recentAlerts && metrics.recentAlerts.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-[var(--border)] p-6">
          <h3 className="text-lg font-semibold mb-4">Recent Alerts</h3>
          <div className="space-y-2">
            {metrics.recentAlerts.map((alert, index) => (
              <div
                key={index}
                className={`p-3 rounded-lg border-l-4 ${
                  alert.level === 'error' ? 'border-red-500 bg-red-50' :
                  alert.level === 'warn' ? 'border-yellow-500 bg-yellow-50' :
                  'border-blue-500 bg-blue-50'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="text-sm font-medium text-[var(--foreground)]">{alert.message}</div>
                    <div className="text-xs text-[var(--text-secondary)] mt-1">
                      {new Date(alert.timestamp).toLocaleString()}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded uppercase font-semibold ${
                    alert.level === 'error' ? 'bg-red-200 text-red-800' :
                    alert.level === 'warn' ? 'bg-yellow-200 text-yellow-800' :
                    'bg-blue-200 text-blue-800'
                  }`}>
                    {alert.level}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Metric Card Component
function MetricCard({
  title,
  value,
  icon,
  color
}: {
  title: string;
  value: string;
  icon: string;
  color: 'green' | 'yellow' | 'red';
}) {
  const colorClasses = {
    green: 'from-green-50 to-green-100 border-green-200',
    yellow: 'from-yellow-50 to-yellow-100 border-yellow-200',
    red: 'from-red-50 to-red-100 border-red-200',
  };

  const iconBgClasses = {
    green: 'bg-green-500',
    yellow: 'bg-yellow-500',
    red: 'bg-red-500',
  };

  return (
    <div className={`bg-gradient-to-br ${colorClasses[color]} border rounded-xl p-4`}>
      <div className="flex items-center gap-3 mb-2">
        <div className={`w-10 h-10 rounded-lg ${iconBgClasses[color]} flex items-center justify-center text-white text-lg shadow`}>
          {icon}
        </div>
        <div className="text-sm font-medium text-[var(--text-secondary)]">{title}</div>
      </div>
      <div className="text-2xl font-bold text-[var(--foreground)]">{value}</div>
    </div>
  );
}

// Timing Bar Component
function TimingBar({
  label,
  value,
  total
}: {
  label: string;
  value: number;
  total: number;
}) {
  const percentage = total > 0 ? (value / total) * 100 : 0;

  return (
    <div>
      <div className="flex justify-between text-sm mb-2">
        <span className="text-[var(--foreground)] font-medium">{label}</span>
        <span className="text-[var(--text-secondary)]">
          {formatDuration(value)} ({percentage.toFixed(1)}%)
        </span>
      </div>
      <div className="h-3 bg-[var(--neutral-100)] rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-[var(--brand-500)] to-[var(--brand-600)] transition-all duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

