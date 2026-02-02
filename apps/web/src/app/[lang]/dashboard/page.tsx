'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTranslation } from '@/lib/i18n/client';
import { jobsApi } from '@/lib/api';
import type { VideoJob } from '@/lib/types';

export default function DashboardPage() {
    const { t } = useTranslation();
    const { user, loading: authLoading } = useAuth();
    const { locale } = useLanguage();
    const router = useRouter();
    const [jobs, setJobs] = useState<VideoJob[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid'); // Default to grid
    const [stuckJobs, setStuckJobs] = useState<VideoJob[]>([]);
    const [expiredJobs, setExpiredJobs] = useState<VideoJob[]>([]);
    const [adminLoading, setAdminLoading] = useState(false);

    useEffect(() => {
        // Auth check
        if (!authLoading && !user) {
            router.push(`/${locale}/login`);
            return;
        }

        if (user) {
            // Fetch user jobs
            jobsApi.getAll()
                .then((res) => {
                    // Sort by createdAt desc by default in frontend too, just in case
                    const sorted = (res.data ?? []).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
                    setJobs(sorted);
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Failed to fetch jobs:', err);
                    setLoading(false);
                });
        }
    }, [user, authLoading, locale, router]);

    const isSuperAdmin = user?.role === 'superadmin';

    const refreshAdminJobs = async () => {
        if (!isSuperAdmin) return;
        setAdminLoading(true);
        try {
            const [stuckRes, expiredRes] = await Promise.all([
                jobsApi.getStuckJobs(50),
                jobsApi.getExpiredJobs(50),
            ]);
            setStuckJobs(stuckRes.data ?? []);
            setExpiredJobs(expiredRes.data ?? []);
        } catch (err) {
            console.error('Failed to fetch admin job health:', err);
        } finally {
            setAdminLoading(false);
        }
    };

    useEffect(() => {
        if (user && isSuperAdmin) {
            refreshAdminJobs();
        }
    }, [user, isSuperAdmin]);

    const [filter, setFilter] = useState<'all' | 'processing' | 'completed' | 'failed'>('all');

    const handleCleanupStuck = async () => {
        if (!confirm('Stuck job cleanup will mark jobs as failed. Continue?')) return;
        try {
            await jobsApi.cleanupStuck();
            await refreshAdminJobs();
        } catch (err) {
            console.error('Failed to cleanup stuck jobs:', err);
            alert('Failed to cleanup stuck jobs');
        }
    };

    const handleCleanupExpired = async () => {
        if (!confirm('Expired signed URLs will be cleared. Continue?')) return;
        try {
            await jobsApi.cleanupExpired();
            await refreshAdminJobs();
        } catch (err) {
            console.error('Failed to cleanup expired URLs:', err);
            alert('Failed to cleanup expired URLs');
        }
    };

    const filteredJobs = jobs.filter(job => {
        if (filter === 'all') return true;
        if (filter === 'completed') return job.status === 'completed';
        if (filter === 'failed') return job.status === 'failed' || job.status === 'cancelled';
        if (filter === 'processing') return !['completed', 'failed', 'cancelled'].includes(job.status);
        return true;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-200 text-green-900 border border-green-300 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800';
            case 'failed': return 'bg-red-200 text-red-900 border border-red-300 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800';
            case 'pending': return 'bg-gray-200 text-gray-900 border border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
            case 'cancelled': return 'bg-yellow-200 text-yellow-900 border border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-800';
            default: return 'bg-blue-200 text-blue-900 border border-blue-300 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800 animate-pulse';
        }
    };

    const getStatusLabel = (status: string) => {
        return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    };

    const handleCancel = async (jobId: string) => {
        if (!confirm(t('dashboard.confirmCancel') || 'Are you sure you want to cancel this job?')) return;
        try {
            await jobsApi.cancel(jobId);
            const res = await jobsApi.getAll();
            setJobs(res.data ?? []);
        } catch (err) {
            console.error('Failed to cancel job:', err);
            alert('Failed to cancel job');
        }
    };

    const handleDelete = async (jobId: string) => {
        if (!confirm(t('dashboard.confirmDelete') || 'Are you sure you want to delete this job? This action cannot be undone.')) return;
        try {
            await jobsApi.delete(jobId);
            setJobs(prev => prev.filter(j => j.id !== jobId));
        } catch (err) {
            console.error('Failed to delete job:', err);
            alert('Failed to delete job');
        }
    };

    if (authLoading || (loading && user)) {
        return (
            <div className="flex justify-center items-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-8 max-w-7xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-[var(--foreground)]">Dashboard</h1>
                    <p className="text-[var(--text-secondary)] mt-1">
                        Welcome back, {user?.name || user?.email}
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    {/* View Toggle */}
                    <div className="bg-[var(--surface)] p-1 rounded-lg border border-[var(--border)] flex">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-2 rounded ${viewMode === 'grid' ? 'bg-[var(--background)] shadow-sm text-purple-600' : 'text-[var(--text-muted)] hover:text-[var(--foreground)]'}`}
                            title="Grid View"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                            </svg>
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            className={`p-2 rounded ${viewMode === 'table' ? 'bg-[var(--background)] shadow-sm text-purple-600' : 'text-[var(--text-muted)] hover:text-[var(--foreground)]'}`}
                            title="List View"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                            </svg>
                        </button>
                    </div>

                    <Link
                        href={`/${locale}/jobs`}
                        className="btn-primary flex items-center gap-2"
                    >
                        <span>+</span> Create New Video
                    </Link>
                </div>
            </div>

            {/* Role Badge */}
            {isSuperAdmin && (
                <div className="mb-6 p-3 bg-purple-100/70 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg flex items-center gap-2 text-purple-800 dark:text-purple-200">
                    <span className="font-semibold">Superadmin Mode</span>
                    <span className="text-sm">- Maintenance tools enabled.</span>
                </div>
            )}

            {/* Filter Tabs */}
            <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2">
                {(['all', 'processing', 'completed', 'failed'] as const).map((f) => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${filter === f
                            ? 'bg-[var(--foreground)] text-[var(--background)]'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--border)]'
                            }`}
                    >
                        {f.charAt(0).toUpperCase() + f.slice(1)}
                        <span className="ml-2 text-xs opacity-70">
                            {f === 'all' ? jobs.length :
                                f === 'processing' ? jobs.filter(j => !['completed', 'failed', 'cancelled'].includes(j.status)).length :
                                    f === 'completed' ? jobs.filter(j => j.status === 'completed').length :
                                        jobs.filter(j => ['failed', 'cancelled'].includes(j.status)).length}
                        </span>
                    </button>
                ))}
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm">
                    <h3 className="text-sm font-medium text-[var(--text-secondary)] mb-2">Total Videos</h3>
                    <p className="text-3xl font-bold text-[var(--foreground)]">{jobs.length}</p>
                </div>
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm">
                    <h3 className="text-sm font-medium text-[var(--text-secondary)] mb-2">Completed</h3>
                    <p className="text-3xl font-bold text-green-600">{jobs.filter(j => j.status === 'completed').length}</p>
                </div>
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm">
                    <h3 className="text-sm font-medium text-[var(--text-secondary)] mb-2">Processing</h3>
                    <p className="text-3xl font-bold text-blue-600">
                        {jobs.filter(j => !['completed', 'failed', 'cancelled', 'pending'].includes(j.status)).length}
                    </p>
                </div>
            </div>

            {isSuperAdmin && (
                <div className="mb-10">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl font-semibold text-[var(--foreground)]">System Health</h2>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={refreshAdminJobs}
                                className="px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--border)]"
                                disabled={adminLoading}
                            >
                                Refresh
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-sm font-medium text-[var(--text-secondary)]">Stuck Jobs</h3>
                                <button
                                    onClick={handleCleanupStuck}
                                    className="text-xs px-2 py-1 rounded border border-red-300 text-red-700 hover:bg-red-50"
                                >
                                    Cleanup
                                </button>
                            </div>
                            <p className="text-3xl font-bold text-red-600">{stuckJobs.length}</p>
                            <div className="mt-3 text-sm text-[var(--text-secondary)]">
                                {stuckJobs.slice(0, 5).map((job) => (
                                    <div key={job.id} className="flex items-center justify-between py-1">
                                        <Link href={`/${locale}/jobs/${job.id}`} className="hover:underline truncate">
                                            {job.previewData?.title || job.id}
                                        </Link>
                                        <span className="text-xs">{job.status}</span>
                                    </div>
                                ))}
                                {stuckJobs.length === 0 && <div>No stuck jobs.</div>}
                            </div>
                        </div>
                        <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-sm font-medium text-[var(--text-secondary)]">Expired Signed URLs</h3>
                                <button
                                    onClick={handleCleanupExpired}
                                    className="text-xs px-2 py-1 rounded border border-amber-300 text-amber-700 hover:bg-amber-50"
                                >
                                    Cleanup
                                </button>
                            </div>
                            <p className="text-3xl font-bold text-amber-600">{expiredJobs.length}</p>
                            <div className="mt-3 text-sm text-[var(--text-secondary)]">
                                {expiredJobs.slice(0, 5).map((job) => (
                                    <div key={job.id} className="flex items-center justify-between py-1">
                                        <Link href={`/${locale}/jobs/${job.id}`} className="hover:underline truncate">
                                            {job.previewData?.title || job.id}
                                        </Link>
                                        <span className="text-xs">{job.signedUrlExpiresAt ? new Date(job.signedUrlExpiresAt).toLocaleString() : 'n/a'}</span>
                                    </div>
                                ))}
                                {expiredJobs.length === 0 && <div>No expired URLs.</div>}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Recent Jobs */}
            <div>
                <h2 className="text-xl font-semibold text-[var(--foreground)] mb-6">Your Videos</h2>

                {filteredJobs.length === 0 ? (
                    <div className="card p-12 text-center text-[var(--text-secondary)] border border-[var(--border)] bg-[var(--card)] rounded-xl">
                        <div className="text-4xl mb-4">🎬</div>
                        <p className="mb-4 text-lg">No videos found.</p>
                        {filter === 'all' && (
                            <Link href={`/${locale}/jobs`} className="btn-primary inline-flex items-center gap-2">
                                <span>+</span> Create your first video
                            </Link>
                        )}
                    </div>
                ) : viewMode === 'grid' ? (
                    // GRID VIEW
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredJobs.map((job) => (
                            <div key={job.id} className="card border border-[var(--border)] bg-[var(--card)] rounded-xl overflow-hidden hover:shadow-lg transition-shadow group relative">
                                {/* Card Header / Image */}
                                <Link href={`/${locale}/jobs/${job.id}`} className="block aspect-video bg-gray-100 dark:bg-gray-800 relative">
                                    {job.previewData?.images?.[0]?.url ? (
                                        <>
                                            <img
                                                src={job.previewData.images[0].url}
                                                alt={job.previewData.title || 'Property'}
                                                className="w-full h-full object-cover"
                                            />
                                            {/* Overlay for status if not completed */}
                                            {job.status !== 'completed' && (
                                                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                                    <div className="text-white text-center">
                                                        <div className="mb-2">
                                                            {job.status === 'failed' ? '❌' : '⚙️'}
                                                        </div>
                                                        <span className="text-sm font-medium px-2 py-1 bg-black/50 rounded-full backdrop-blur-sm">
                                                            {getStatusLabel(job.status)}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                            {/* Play button overlay for completed */}
                                            {job.status === 'completed' && (
                                                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                                    <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center pl-1 shadow-lg transform scale-90 group-hover:scale-100 transition-transform">
                                                        <svg className="w-6 h-6 text-purple-600" fill="currentColor" viewBox="0 0 24 24">
                                                            <path d="M8 5v14l11-7z" />
                                                        </svg>
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-[var(--text-secondary)]">
                                            🏠
                                        </div>
                                    )}
                                </Link>

                                {/* Card Body */}
                                <div className="p-4">
                                    <div className="flex justify-between items-start mb-2">
                                        <h3 className="font-semibold text-[var(--foreground)] line-clamp-1 pr-2" title={job.previewData?.title}>
                                            {job.previewData?.title || 'Untitled Property'}
                                        </h3>
                                        <button
                                            onClick={() => handleDelete(job.id)}
                                            className="text-gray-400 hover:text-red-500 transition-colors"
                                            title="Delete"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                    </div>

                                    <div className="text-sm text-[var(--text-secondary)] mb-3 flex items-center gap-1">
                                        <span className={`w-2 h-2 rounded-full ${job.status === 'completed' ? 'bg-green-500' :
                                            job.status === 'failed' ? 'bg-red-500' :
                                                'bg-blue-500 animate-pulse'
                                            }`} />
                                        {getStatusLabel(job.status)}
                                    </div>

                                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mt-auto pt-3 border-t border-[var(--border)]">
                                        <span>{new Date(job.createdAt).toLocaleDateString()}</span>

                                        {['pending', 'scraping', 'awaiting_approval', 'generating_story', 'generating_voice', 'generating_subtitles', 'rendering'].includes(job.status) ? (
                                            <button
                                                onClick={() => handleCancel(job.id)}
                                                className="p-1 text-yellow-600 hover:text-yellow-700 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 rounded transition-colors"
                                                title="Cancel Job"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                </svg>
                                            </button>
                                        ) : (
                                            <Link href={`/${locale}/jobs/${job.id}`} className="text-purple-600 hover:text-purple-700 font-medium">
                                                Details
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    // TABLE VIEW
                    <div className="overflow-x-auto bg-[var(--card)] rounded-xl border border-[var(--border)]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-[var(--surface)] text-[var(--text-muted)] border-b border-[var(--border)]">
                                <tr>
                                    <th className="px-6 py-4 font-medium">Video</th>
                                    <th className="px-6 py-4 font-medium">Status</th>
                                    <th className="px-6 py-4 font-medium">Date</th>
                                    <th className="px-6 py-4 font-medium text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border)]">
                                {filteredJobs.map((job) => (
                                    <tr key={job.id} className="hover:bg-[var(--surface)] transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-4">
                                                <div className="w-16 h-10 rounded overflow-hidden bg-gray-100 flex-shrink-0">
                                                    {job.previewData?.images?.[0]?.url ? (
                                                        <img src={job.previewData.images[0].url} className="w-full h-full object-cover" alt="" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-gray-400">🏠</div>
                                                    )}
                                                </div>
                                                <Link href={`/${locale}/jobs/${job.id}`} className="font-medium text-[var(--foreground)] hover:text-purple-600 truncate max-w-[200px] block">
                                                    {job.previewData?.title || 'Untitled Property'}
                                                </Link>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(job.status)}`}>
                                                {getStatusLabel(job.status)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-[var(--text-secondary)]">
                                            {new Date(job.createdAt).toLocaleDateString()}
                                            <span className="text-xs text-[var(--text-muted)] block">
                                                {new Date(job.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-3">
                                                {job.status === 'failed' && (
                                                    <button
                                                        onClick={async () => {
                                                            try {
                                                                setLoading(true);
                                                                await jobsApi.retry(job.id);
                                                                // Refresh list
                                                                const res = await jobsApi.getAll();
                                                                const sorted = (res.data ?? []).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
                                                                setJobs(sorted);
                                                            } catch (e) {
                                                                alert('Retry failed');
                                                            } finally {
                                                                setLoading(false);
                                                            }
                                                        }}
                                                        className="text-purple-600 hover:text-purple-700 text-xs font-medium"
                                                    >
                                                        Retry
                                                    </button>
                                                )}
                                                {['pending', 'scraping', 'awaiting_approval', 'generating_story', 'generating_voice', 'generating_subtitles', 'rendering'].includes(job.status) && (
                                                    <button
                                                        onClick={() => handleCancel(job.id)}
                                                        className="p-1 text-yellow-600 hover:text-yellow-700 transition-colors"
                                                        title="Cancel Job"
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                        </svg>
                                                    </button>
                                                )}
                                                <Link
                                                    href={`/${locale}/jobs/${job.id}`}
                                                    className="p-1 text-[var(--text-muted)] hover:text-purple-600 transition-colors"
                                                    title="View Details"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                    </svg>
                                                </Link>
                                                <button
                                                    onClick={() => handleDelete(job.id)}
                                                    className="p-1 text-[var(--text-muted)] hover:text-red-500 transition-colors"
                                                    title="Delete"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
