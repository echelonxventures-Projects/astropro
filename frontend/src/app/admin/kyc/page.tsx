'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { adminApi } from '@/lib/api';
import type { KycRecord, KycFilters, KycStats, PaginatedResponse, KycStatus, KycDocumentType } from '@/lib/api/types';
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
  Loader2,
  ChevronLeft,
  ChevronRight,
  Shield,
  XCircle,
  CheckCircle,
  FileText,
  Search,
  Filter,
  Eye,
  AlertCircle,
  Clock,
  Download,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function AdminKycPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<KycStats | null>(null);
  const [kycRecords, setKycRecords] = useState<KycRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approveNotes, setApproveNotes] = useState('');
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [viewingRecord, setViewingRecord] = useState<KycRecord | null>(null);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [filters, setFilters] = useState<KycFilters>({
    status: undefined,
    documentType: undefined,
    search: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'SUPER_ADMIN')) {
      router.push('/user');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      fetchStats();
      fetchKycRecords();
    }
  }, [user, page, activeTab]);

  const fetchStats = async () => {
    try {
      const data = await adminApi.getKycStats();
      setStats(data);
    } catch (error) {
      console.error('Failed to fetch KYC stats:', error);
    }
  };

  const fetchKycRecords = async () => {
    setIsLoading(true);
    try {
      const statusFilter = activeTab === 'all' ? undefined : activeTab.toUpperCase() as KycStatus;
      const data = await adminApi.listKycRecords({
        ...filters,
        status: statusFilter,
        page,
        limit: 20,
      });
      setKycRecords(data.items);
      setTotalPages(data.totalPages);
      setTotalCount(data.total);
    } catch (error) {
      console.error('Failed to fetch KYC records:', error);
      toast({ title: 'Error', description: 'Failed to load KYC records', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!approvingId) return;
    try {
      await adminApi.approveKycRecord(approvingId, approveNotes);
      toast({ title: 'Success', description: 'KYC record approved successfully' });
      setShowApproveDialog(false);
      setApproveNotes('');
      fetchKycRecords();
      fetchStats();
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Failed to approve', variant: 'destructive' });
    }
  };

  const handleReject = async () => {
    if (!rejectingId || !rejectReason.trim()) return;
    try {
      await adminApi.rejectKycRecord(rejectingId, rejectReason);
      toast({ title: 'Success', description: 'KYC record rejected' });
      setShowRejectDialog(false);
      setRejectReason('');
      fetchKycRecords();
      fetchStats();
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Failed to reject', variant: 'destructive' });
    }
  };

  const handleView = (record: KycRecord) => {
    setViewingRecord(record);
    setShowViewDialog(true);
  };

  const getStatusBadge = (status: KycStatus) => {
    switch (status) {
      case 'PENDING':
        return <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" /> Pending</Badge>;
      case 'APPROVED':
        return <Badge variant="default"><CheckCircle className="h-3 w-3 mr-1" /> Approved</Badge>;
      case 'REJECTED':
        return <Badge variant="destructive"><XCircle className="h-3 w-3 mr-1" /> Rejected</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getDocumentTypeLabel = (type: KycDocumentType) => {
    const labels: Record<KycDocumentType, string> = {
      PASSPORT: 'Passport',
      DRIVING_LICENSE: 'Driving License',
      NATIONAL_ID: 'National ID',
      PROFESSIONAL_LICENSE: 'Professional License',
    };
    return labels[type] || type;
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
            <span className="text-lg font-semibold">KYC Management</span>
            <Badge variant="outline" className="text-xs">SUPER_ADMIN</Badge>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <a href="/admin" className="hover:underline">Dashboard</a>
            <a href="/admin/emails/preview" className="hover:underline">Email Templates</a>
            <a href="/user" className="hover:underline">User Dashboard</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl flex-1 px-4 py-8 w-full">
        {isLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : (
          <>
            {/* Stats Cards */}
            {stats && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Records</CardTitle>
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.total}</div>
                    <p className="text-xs text-muted-foreground">All KYC submissions</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Pending Review</CardTitle>
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {stats.byStatus.find(s => s.status === 'PENDING')?.count ?? 0}
                    </div>
                    <p className="text-xs text-muted-foreground">Awaiting action</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Approved</CardTitle>
                    <CheckCircle className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">
                      {stats.byStatus.find(s => s.status === 'APPROVED')?.count ?? 0}
                    </div>
                    <p className="text-xs text-muted-foreground">Verified documents</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Rejected</CardTitle>
                    <XCircle className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">
                      {stats.byStatus.find(s => s.status === 'REJECTED')?.count ?? 0}
                    </div>
                    <p className="text-xs text-muted-foreground">Requires resubmission</p>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Filters */}
            <Card className="mb-6">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                  <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
                    <Select
                      value={filters.status ?? 'all'}
                      onValueChange={(value) => setFilters(prev => ({ ...prev, status: value === 'all' ? undefined : value as KycStatus }))}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="All Statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Statuses</SelectItem>
                        <SelectItem value="PENDING">Pending</SelectItem>
                        <SelectItem value="APPROVED">Approved</SelectItem>
                        <SelectItem value="REJECTED">Rejected</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select
                      value={filters.documentType ?? 'all'}
                      onValueChange={(value) => setFilters(prev => ({ ...prev, documentType: value === 'all' ? undefined : value as KycDocumentType }))}
                    >
                      <SelectTrigger className="w-[200px]">
                        <SelectValue placeholder="All Document Types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Document Types</SelectItem>
                        <SelectItem value="PASSPORT">Passport</SelectItem>
                        <SelectItem value="DRIVING_LICENSE">Driving License</SelectItem>
                        <SelectItem value="NATIONAL_ID">National ID</SelectItem>
                        <SelectItem value="PROFESSIONAL_LICENSE">Professional License</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Search by user email/name..."
                      value={filters.search || ''}
                      onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                      className="w-[250px]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">{totalCount} records</span>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="px-4 text-sm">Page {page} of {totalPages}</span>
                        <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* KYC Records List */}
            <div className="space-y-4">
              {kycRecords.length === 0 ? (
                <Card className="py-12 text-center">
                  <CardContent>
                    <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No KYC records found</h3>
                    <p className="text-muted-foreground">
                      {activeTab === 'all' ? 'No KYC submissions yet' : `No ${activeTab.toLowerCase()} KYC records`}
                    </p>
                  </CardContent>
                </Card>
              ) : (
                kycRecords.map((record) => (
                  <Card key={record.id}>
                    <CardContent className="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <Avatar className="h-12 w-12">
                            <AvatarFallback>{record.user.firstName[0]}{record.user.lastName[0]}</AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold">{record.user.firstName} {record.user.lastName}</h3>
                              <Badge variant="outline" className="text-xs capitalize">{record.user.role.toLowerCase()}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">{record.user.email}</p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              <Badge variant="secondary" className="text-xs">{getDocumentTypeLabel(record.documentType)}</Badge>
                              <Badge variant="outline" className="text-xs">Doc: {record.documentNumber}</Badge>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground hidden sm:block">
                            Submitted {formatDistanceToNow(new Date(record.createdAt), { addSuffix: true })}
                          </span>
                          {getStatusBadge(record.status)}
                          <Button variant="outline" size="sm" onClick={() => handleView(record)}>
                            <Eye className="h-4 w-4 mr-1" />
                            View
                          </Button>
                          {record.status === 'PENDING' && (
                            <>
                              <Button variant="outline" size="sm" onClick={() => { setApprovingId(record.id); setShowApproveDialog(true); }}>
                                <CheckCircle className="h-4 w-4 mr-1" />
                                Approve
                              </Button>
                              <Button variant="destructive" size="sm" onClick={() => { setRejectingId(record.id); setShowRejectDialog(true); }}>
                                <XCircle className="h-4 w-4 mr-1" />
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="px-4 text-sm">Page {page} of {totalPages}</span>
                  <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* View Dialog */}
      {showViewDialog && viewingRecord && (
        <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-auto">
            <DialogHeader>
              <DialogTitle>KYC Record Details</DialogTitle>
              <DialogDescription>Document Type: {getDocumentTypeLabel(viewingRecord.documentType)}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="text-muted-foreground">Document Number</Label>
                  <p className="font-mono">{viewingRecord.documentNumber}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <div>{getStatusBadge(viewingRecord.status)}</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Document Type</Label>
                  <p>{getDocumentTypeLabel(viewingRecord.documentType)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Submitted</Label>
                  <p>{format(new Date(viewingRecord.createdAt), 'MMM d, yyyy h:mm a')}</p>
                </div>
                {viewingRecord.reviewedAt && (
                  <div>
                    <Label className="text-muted-foreground">Reviewed</Label>
                    <p>{format(new Date(viewingRecord.reviewedAt), 'MMM d, yyyy h:mm a')}</p>
                  </div>
                )}
                {viewingRecord.reviewedBy && (
                  <div>
                    <Label className="text-muted-foreground">Reviewed By</Label>
                    <p>{viewingRecord.reviewedBy}</p>
                  </div>
                )}
              </div>

              <Separator />

              <div>
                <Label className="text-muted-foreground">User Information</Label>
                <div className="grid gap-4 sm:grid-cols-2 mt-2">
                  <div>
                    <p className="text-sm text-muted-foreground">Name</p>
                    <p className="font-medium">{viewingRecord.user.firstName} {viewingRecord.user.lastName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Email</p>
                    <p className="font-medium">{viewingRecord.user.email}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Role</p>
                    <p className="font-medium capitalize">{viewingRecord.user.role.toLowerCase()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Status</p>
                    <p className="font-medium capitalize">{viewingRecord.user.status.toLowerCase()}</p>
                  </div>
                </div>
              </div>

              {viewingRecord.user.consultant && (
                <div>
                  <Label className="text-muted-foreground">Consultant Profile</Label>
                  <div className="grid gap-4 sm:grid-cols-2 mt-2">
                    <div>
                      <p className="text-sm text-muted-foreground">Domain</p>
                      <p className="font-medium">{viewingRecord.user.consultant.domain}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Verification Status</p>
                      <Badge variant={viewingRecord.user.consultant.verificationStatus === 'VERIFIED' ? 'default' : viewingRecord.user.consultant.verificationStatus === 'PENDING' ? 'secondary' : 'destructive'}>
                        {viewingRecord.user.consultant.verificationStatus}
                      </Badge>
                    </div>
                  </div>
                </div>
              )}

              {viewingRecord.reviewNotes && (
                <div>
                  <Label className="text-muted-foreground">Review Notes</Label>
                  <p className="mt-2 p-3 bg-muted rounded-lg">{viewingRecord.reviewNotes}</p>
                </div>
              )}

              <Separator />

              <div>
                <Label className="text-muted-foreground">Document Images</Label>
                <div className="grid gap-4 sm:grid-cols-2 mt-2">
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">Front</p>
                    <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
                      <img
                        src={viewingRecord.documentFrontUrl}
                        alt="Document front"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  {viewingRecord.documentBackUrl && (
                    <div>
                      <p className="text-sm text-muted-foreground mb-1">Back</p>
                      <div className="relative aspect-video bg-muted rounded-lg overflow-hidden">
                        <img
                          src={viewingRecord.documentBackUrl}
                          alt="Document back"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowViewDialog(false)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Approve Dialog */}
      {showApproveDialog && (
        <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Approve KYC Record</DialogTitle>
              <DialogDescription>Add optional notes about this approval</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="approveNotes">Notes</Label>
                <Textarea id="approveNotes" value={approveNotes} onChange={e => setApproveNotes(e.target.value)} rows={3} placeholder="Optional approval notes..." />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setShowApproveDialog(false); setApproveNotes(''); }}>Cancel</Button>
              <Button onClick={handleApprove}>Approve</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Reject Dialog */}
      {showRejectDialog && (
        <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Reject KYC Record</DialogTitle>
              <DialogDescription>Provide a reason for rejection (required)</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="rejectReason">Reason</Label>
                <Textarea id="rejectReason" value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="Reason for rejection..." required />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setShowRejectDialog(false); setRejectReason(''); }}>Cancel</Button>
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