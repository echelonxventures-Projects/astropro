'use client';

import { useEffect, useState } from 'react';
import { consultantsApi } from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Loader2,
  Download,
  Banknote,
  CreditCard,
  AlertCircle,
  CheckCircle,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { cn } from '@/lib/utils/cn';

interface EarningsOverview {
  total: number;
  thisMonth: number;
  lastMonth: number;
  pending: number;
  currency: string;
  trend: number;
}

interface EarningItem {
  id: string;
  amount: number;
  consultantEarning: number;
  currency: string;
  status: string;
  paidAt: string | null;
  appointment: {
    id: string;
    bookingReference: string;
    scheduledAt: string;
    user: {
      firstName: string;
      lastName: string;
    };
  };
}

interface PaginatedEarnings {
  items: EarningItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface PayoutRequest {
  amount: number;
  currency: string;
  bankDetails: {
    accountName: string;
    accountNumber: string;
    bankName: string;
    ifscCode: string;
  };
}

interface Payout {
  id: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  bankDetails: any;
  createdAt: string;
  processedAt: string | null;
}

export default function EarningsPage() {
  const [overview, setOverview] = useState<EarningsOverview | null>(null);
  const [earnings, setEarnings] = useState<EarningItem[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState({
    fromDate: '',
    toDate: '',
  });
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [isRequestingPayout, setIsRequestingPayout] = useState(false);
  const [payoutForm, setPayoutForm] = useState<PayoutRequest>({
    amount: 0,
    currency: 'USD',
    bankDetails: {
      accountName: '',
      accountNumber: '',
      bankName: '',
      ifscCode: '',
    },
  });
  const [availableBalance, setAvailableBalance] = useState(0);

  useEffect(() => {
    fetchEarningsOverview();
    fetchEarnings();
    fetchPayouts();
  }, [pagination.page, filters.fromDate, filters.toDate, activeTab]);

  const fetchEarningsOverview = async () => {
    try {
      const response = await consultantsApi.getDashboardOverview();
      const earningsData = response.earnings;
      const trend = earningsData.lastMonth > 0
        ? ((earningsData.thisMonth - earningsData.lastMonth) / earningsData.lastMonth) * 100
        : earningsData.thisMonth > 0 ? 100 : 0;

      setOverview({
        total: earningsData.total,
        thisMonth: earningsData.thisMonth,
        lastMonth: earningsData.lastMonth,
        pending: earningsData.pending,
        currency: earningsData.currency,
        trend,
      });
      setAvailableBalance(earningsData.pending);
    } catch (err) {
      console.error('Failed to fetch earnings overview:', err);
    }
  };

  const fetchEarnings = async () => {
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      };
      const response = await consultantsApi.getConsultantEarnings(params);
      setEarnings(response.items);
      setPagination(prev => ({
        ...prev,
        total: response.total,
        totalPages: response.totalPages,
      }));
    } catch (err) {
      console.error('Failed to fetch earnings:', err);
    }
  };

  const fetchPayouts = async () => {
    try {
      const response = await consultantsApi.getConsultantPayouts({ page: 1, limit: 10 });
      setPayouts(response.items || []);
    } catch (err) {
      console.error('Failed to fetch payouts:', err);
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const handleRequestPayout = async () => {
    try {
      setIsRequestingPayout(true);
      await consultantsApi.requestPayout(payoutForm.amount, payoutForm.bankDetails);
      setShowPayoutModal(false);
      fetchEarningsOverview();
      fetchPayouts();
    } catch (err) {
      console.error('Failed to request payout:', err);
      setError('Failed to request payout. Please try again.');
    } finally {
      setIsRequestingPayout(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCEEDED':
        return <Badge variant="success"><CheckCircle className="h-3 w-3 mr-1" /> Completed</Badge>;
      case 'PENDING':
        return <Badge variant="warning"><Clock className="h-3 w-3 mr-1" /> Pending</Badge>;
      case 'FAILED':
        return <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" /> Failed</Badge>;
      case 'REFUNDED':
        return <Badge variant="secondary">Refunded</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getPayoutStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <Badge variant="success"><CheckCircle className="h-3 w-3 mr-1" /> Completed</Badge>;
      case 'PROCESSING':
        return <Badge variant="warning"><Clock className="h-3 w-3 mr-1" /> Processing</Badge>;
      case 'FAILED':
        return <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" /> Failed</Badge>;
      case 'PENDING':
        return <Badge variant="secondary">Pending</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Earnings</h1>
          <p className="text-muted-foreground">Track your revenue and manage payouts</p>
        </div>
        <Button onClick={() => setShowPayoutModal(true)} disabled={availableBalance <= 0}>
          <Banknote className="h-4 w-4 mr-2" />
          Request Payout
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-destructive">
          {error}
        </div>
      )}

      {/* Overview Stats */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="payouts">Payouts</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          {overview && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Total Earnings</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatCurrency(overview.total, overview.currency)}</div>
                  <p className="text-xs text-muted-foreground">All time</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">This Month</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatCurrency(overview.thisMonth, overview.currency)}</div>
                  <div className="flex items-center gap-1 mt-2">
                    {overview.trend >= 0 ? (
                      <TrendingUp className="h-3 w-3 text-green-500" />
                    ) : (
                      <TrendingDown className="h-3 w-3 text-red-500" />
                    )}
                    <span className={cn('text-xs font-medium', overview.trend >= 0 ? 'text-green-500' : 'text-red-500')}>
                      {Math.abs(overview.trend).toFixed(1)}% vs last month
                    </span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Available for Payout</CardTitle>
                  <Banknote className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">{formatCurrency(overview.pending, overview.currency)}</div>
                  <p className="text-xs text-muted-foreground">Pending clearance</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Last Month</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatCurrency(overview.lastMonth, overview.currency)}</div>
                  <p className="text-xs text-muted-foreground">Previous period</p>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="transactions">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Transaction History</CardTitle>
              <div className="flex gap-2">
                <Input
                  type="date"
                  placeholder="From Date"
                  value={filters.fromDate}
                  onChange={(e) => handleFilterChange('fromDate', e.target.value)}
                  className="w-[160px]"
                />
                <Input
                  type="date"
                  placeholder="To Date"
                  value={filters.toDate}
                  onChange={(e) => handleFilterChange('toDate', e.target.value)}
                  className="w-[160px]"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {earnings.length === 0 ? (
                <div className="text-center py-12">
                  <DollarSign className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No transactions found</h3>
                  <p className="text-muted-foreground">Completed payments will appear here</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Date</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Client</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Appointment</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Amount</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Your Earning</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {earnings.map((earning) => (
                        <tr key={earning.id} className="hover:bg-accent/50 transition-colors">
                          <td className="px-4 py-4">
                            <p className="font-medium">{format(parseISO(earning.paidAt || earning.appointment.scheduledAt), 'MMM d, yyyy')}</p>
                            <p className="text-sm text-muted-foreground">{format(parseISO(earning.paidAt || earning.appointment.scheduledAt), 'h:mm a')}</p>
                          </td>
                          <td className="px-4 py-4">
                            <p className="font-medium">{earning.appointment.user.firstName} {earning.appointment.user.lastName}</p>
                          </td>
                          <td className="px-4 py-4">
                            <p className="text-sm text-muted-foreground">Ref: {earning.appointment.bookingReference}</p>
                            <p className="text-xs text-muted-foreground">{format(parseISO(earning.appointment.scheduledAt), 'MMM d, yyyy')}</p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-medium">{formatCurrency(earning.amount, earning.currency)}</span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-medium text-green-600">{formatCurrency(earning.consultantEarning, earning.currency)}</span>
                          </td>
                          <td className="px-4 py-4">
                            {getStatusBadge(earning.status)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between p-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Showing {(pagination.page - 1) * pagination.limit + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} transactions
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))} disabled={pagination.page === 1}>Previous</Button>
                    <span className="px-3 text-sm">Page {pagination.page} of {pagination.totalPages}</span>
                    <Button variant="outline" size="sm" onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))} disabled={pagination.page === pagination.totalPages}>Next</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payouts">
          <Card>
            <CardHeader>
              <CardTitle>Payout History</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {payouts.length === 0 ? (
                <div className="text-center py-12">
                  <CreditCard className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No payouts yet</h3>
                  <p className="text-muted-foreground">Request your first payout when you have available balance</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Requested</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Amount</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Bank Details</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                        <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Processed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {payouts.map((payout) => (
                        <tr key={payout.id} className="hover:bg-accent/50 transition-colors">
                          <td className="px-4 py-4">
                            <p className="font-medium">{format(parseISO(payout.createdAt), 'MMM d, yyyy')}</p>
                            <p className="text-sm text-muted-foreground">{format(parseISO(payout.createdAt), 'h:mm a')}</p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-medium">{formatCurrency(payout.amount, payout.currency)}</span>
                          </td>
                          <td className="px-4 py-4">
                            <p className="text-sm">{payout.bankDetails?.bankName}</p>
                            <p className="text-xs text-muted-foreground">****{payout.bankDetails?.accountNumber?.slice(-4)}</p>
                          </td>
                          <td className="px-4 py-4">
                            {getPayoutStatusBadge(payout.status)}
                          </td>
                          <td className="px-4 py-4">
                            {payout.processedAt ? (
                              <p className="text-sm">{format(parseISO(payout.processedAt), 'MMM d, yyyy')}</p>
                            ) : (
                              <p className="text-sm text-muted-foreground">—</p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Payout Modal */}
      {showPayoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Request Payout</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Available Balance</label>
                <p className="text-2xl font-bold text-green-600">{overview ? formatCurrency(overview.pending, overview.currency) : '$0.00'}</p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Amount to Withdraw</label>
                <Input
                  type="number"
                  min="1"
                  max={overview?.pending || 0}
                  step="0.01"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm(prev => ({ ...prev, amount: parseFloat(e.target.value) || 0 }))}
                  placeholder="Enter amount"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Account Name</label>
                  <Input
                    value={payoutForm.bankDetails.accountName}
                    onChange={(e) => setPayoutForm(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, accountName: e.target.value } }))}
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Bank Name</label>
                  <Input
                    value={payoutForm.bankDetails.bankName}
                    onChange={(e) => setPayoutForm(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, bankName: e.target.value } }))}
                    placeholder="Bank Name"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium mb-1">Account Number</label>
                  <Input
                    value={payoutForm.bankDetails.accountNumber}
                    onChange={(e) => setPayoutForm(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, accountNumber: e.target.value } }))}
                    placeholder="Account Number"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium mb-1">IFSC Code</label>
                  <Input
                    value={payoutForm.bankDetails.ifscCode}
                    onChange={(e) => setPayoutForm(prev => ({ ...prev, bankDetails: { ...prev.bankDetails, ifscCode: e.target.value } }))}
                    placeholder="IFSC Code"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setShowPayoutModal(false)}>Cancel</Button>
                <Button className="flex-1" onClick={handleRequestPayout} disabled={isRequestingPayout || payoutForm.amount <= 0 || !payoutForm.bankDetails.accountName || !payoutForm.bankDetails.accountNumber || !payoutForm.bankDetails.bankName || !payoutForm.bankDetails.ifscCode}>
                  {isRequestingPayout ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : ''}Request Payout
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}