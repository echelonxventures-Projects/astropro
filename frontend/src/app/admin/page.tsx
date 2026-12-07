'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { adminApi } from '@/lib/api';
import type { AdminStats, VerificationQueueItem, AuditLog, PaginatedResponse } from '@/lib/api/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Users,
  UserCheck,
  UserX,
  Calendar,
  DollarSign,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Shield,
  XCircle,
  CheckCircle,
  FileText,
  Search,
  Filter,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';

export default function AdminDashboard() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [verificationQueue, setVerificationQueue] = useState<VerificationQueueItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'verification' | 'audit'>('overview');
  const [queuePage, setQueuePage] = useState(1);
  const [queueTotalPages, setQueueTotalPages] = useState(0);
  const [logPage, setLogPage] = useState(1);
  const [logTotalPages, setLogTotalPages] = useState(0);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [showVerifyDialog, setShowVerifyDialog] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'SUPER_ADMIN')) {
      router.push('/user');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      fetchStats();
      fetchVerificationQueue();
      fetchAuditLogs();
    }
  }, [user, queuePage, logPage]);

  const fetchStats = async () => {
    try {
      const data = await adminApi.getStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const fetchVerificationQueue = async () => {
    try {
      const data = await adminApi.getVerificationQueue({ page: queuePage, limit: 10 });
      setVerificationQueue(data.items);
      setQueueTotalPages(data.totalPages);
    } catch (error) {
      console.error('Failed to fetch verification queue:', error);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const data = await adminApi.getAuditLogs({ page: logPage, limit: 20 });
      setAuditLogs(data.items);
      setLogTotalPages(data.totalPages);
    } catch (error) {
      console.error('Failed to fetch audit logs:', error);
    }
  };

  const handleVerify = async () => {
    if (!verifyingId) return;
    try {
      await adminApi.verifyConsultant(verifyingId, verifyNotes);
      toast({ title: 'Success', description: 'Consultant verified successfully' });
      setShowVerifyDialog(false);
      setVerifyNotes('');
      fetchVerificationQueue();
      fetchStats();
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Failed to verify', variant: 'destructive' });
    }
  };

  const handleReject = async () => {
    if (!rejectingId || !rejectReason.trim()) return;
    try {
      await adminApi.rejectConsultant(rejectingId, rejectReason);
      toast({ title: 'Success', description: 'Consultant rejected' });
      setShowRejectDialog(false);
      setRejectReason('');
      fetchVerificationQueue();
      fetchStats();
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Failed to reject', variant: 'destructive' });
    }
  };

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!user || user.role !== 'SUPER_ADMIN') {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-4">
            <span className="text-lg font-semibold">Admin Dashboard</span>
            <Badge variant="outline" className="text-xs">SUPER_ADMIN</Badge>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <a href="/user" className="hover:underline">User Dashboard</a>
            <a href="/consultants" className="hover:underline">Consultants</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl flex-1 px-4 py-8 w-full">
        {isLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <>
            {activeTab === 'overview' && stats && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.users.total}</div>
                      <p className="text-xs text-muted-foreground">
                        Active: {stats.users.active} | Suspended: {stats.users.suspended} | Deleted: {stats.users.deleted}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Consultants</CardTitle>
                      <UserCheck className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.consultants.total}</div>
                      <p className="text-xs text-muted-foreground">
                        Verified: {stats.consultants.verified} | Pending: {stats.consultants.pending} | Rejected: {stats.consultants.rejected}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Appointments</CardTitle>
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.appointments.total}</div>
                      <p className="text-xs text-muted-foreground">
                        Confirmed: {stats.appointments.confirmed} | Pending: {stats.appointments.pending} | Cancelled: {stats.appointments.cancelled}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Revenue</CardTitle>
                      <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">${stats.revenue.total.toLocaleString()}</div>
                      <p className="text-xs text-muted-foreground">
                        This month: ${stats.revenue.thisMonth.toLocaleString()} | Last month: ${stats.revenue.lastMonth.toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="flex gap-4 flex-wrap">
                    <Button onClick={() => setActiveTab('verification')}>
                      <Shield className="h-4 w-4 mr-2" />
                      Review Verification Queue ({stats.consultants.pending})
                    </Button>
                    <Button variant="outline" onClick={() => setActiveTab('audit')}>
                      <FileText className="h-4 w-4 mr-2" />
                      View Audit Logs
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === 'verification' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold">Verification Queue</h2>
                  <Badge variant="outline">{verificationQueue.length} pending</Badge>
                </div>
                {verificationQueue.length === 0 ? (
                  <Card className="py-12 text-center">
                    <CardContent>
                      <Shield className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                      <h3 className="text-lg font-semibold mb-2">No pending verifications</h3>
                      <p className="text-muted-foreground">All consultant applications have been reviewed</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <div className="space-y-4">
                      {verificationQueue.map((item) => (
                        <Card key={item.id}>
                          <CardContent className="p-4">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <Avatar className="h-12 w-12">
                                  <AvatarFallback>{item.displayName[0]}</AvatarFallback>
                                </Avatar>
                                <div>
                                  <h3 className="font-semibold">{item.displayName}</h3>
                                  <p className="text-sm text-muted-foreground">{item.domain}</p>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {item.specialties.map((s) => (
                                      <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">
                                  Submitted {formatDistanceToNow(new Date(item.submittedAt), { addSuffix: true })}
                                </span>
                                <Button variant="outline" size="sm" onClick={() => { setVerifyingId(item.id); setShowVerifyDialog(true); }}>
                                  <CheckCircle className="h-4 w-4 mr-1" />
                                  Verify
                                </Button>
                                <Button variant="destructive" size="sm" onClick={() => { setRejectingId(item.id); setShowRejectDialog(true); }}>
                                  <XCircle className="h-4 w-4 mr-1" />
                                  Reject
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    {queueTotalPages > 1 && (
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setQueuePage(p => Math.max(1, p - 1))} disabled={queuePage === 1}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="px-4 text-sm">Page {queuePage} of {queueTotalPages}</span>
                        <Button variant="outline" size="sm" onClick={() => setQueuePage(p => Math.min(queueTotalPages, p + 1))} disabled={queuePage === queueTotalPages}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'audit' && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold">Audit Logs</h2>
                {auditLogs.length === 0 ? (
                  <Card className="py-12 text-center">
                    <CardContent>
                      <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                      <h3 className="text-lg font-semibold mb-2">No audit logs</h3>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <div className="space-y-2">
                      {auditLogs.map((log) => (
                        <Card key={log.id}>
                          <CardContent className="p-4">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <div className="p-2 bg-muted rounded-lg">
                                  <FileText className="h-4 w-4" />
                                </div>
                                <div>
                                  <p className="font-medium">{log.action} on {log.entity}</p>
                                  <p className="text-sm text-muted-foreground">{log.entityId || 'N/A'}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span>{log.userId || 'System'}</span>
                                <span>{format(new Date(log.createdAt), 'MMM d, yyyy h:mm a')}</span>
                                <span>{log.ip || 'N/A'}</span>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                    {logTotalPages > 1 && (
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setLogPage(p => Math.max(1, p - 1))} disabled={logPage === 1}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="px-4 text-sm">Page {logPage} of {logTotalPages}</span>
                        <Button variant="outline" size="sm" onClick={() => setLogPage(p => Math.min(logTotalPages, p + 1))} disabled={logPage === logTotalPages}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

          </>
        )}
      </main>

      {showVerifyDialog && (
        <Dialog open={showVerifyDialog} onOpenChange={setShowVerifyDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Verify Consultant</DialogTitle>
              <DialogDescription>Add optional notes about this verification</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="verifyNotes">Notes</Label>
                <Textarea id="verifyNotes" value={verifyNotes} onChange={e => setVerifyNotes(e.target.value)} rows={3} placeholder="Optional verification notes..." />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowVerifyDialog(false)}>Cancel</Button>
              <Button onClick={handleVerify}>Verify</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {showRejectDialog && (
        <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Reject Consultant</DialogTitle>
              <DialogDescription>Provide a reason for rejection (required)</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="rejectReason">Reason</Label>
                <Textarea id="rejectReason" value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="Reason for rejection..." required />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowRejectDialog(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleReject} disabled={!rejectReason.trim()}>Reject</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Consultancy Platform
      </footer>
    </div>
  );
}