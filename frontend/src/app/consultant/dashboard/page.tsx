'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/providers/auth-provider';
import { consultantsApi } from '@/lib/api';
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
  Calendar,
  DollarSign,
  Users,
  Star,
  Clock,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Loader2,
  Download,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils/cn';

// Client-side only style injection
useEffect(() => {
  const style = document.createElement('style');
  style.textContent = `
    .card-hover {
      text-decoration: none;
      color: inherit;
    }
    .card-hover:focus-visible {
      outline: 2px solid hsl(var(--primary));
      outline-offset: 2px;
      border-radius: 0.5rem;
    }
  `;
  document.head.appendChild(style);
  return () => {
    document.head.removeChild(style);
  };
}, []);

interface DashboardOverview {
  consultant: {
    id: string;
    verificationStatus: string;
    isAvailable: boolean;
    ratingAvg: number;
    ratingCount: number;
    totalConsultations: number;
    consultationFee: number;
    currency: string;
  };
  appointments: {
    upcoming: number;
    total: number;
    completed: number;
    thisMonth: number;
    lastMonth: number;
    pending: number;
  };
  earnings: {
    total: number;
    thisMonth: number;
    lastMonth: number;
    pending: number;
    currency: string;
  };
  recentReviews: Array<{
    id: string;
    rating: number;
    title: string | null;
    comment: string | null;
    createdAt: string;
    user: {
      firstName: string;
      lastName: string;
      avatarUrl: string | null;
    };
    appointment: {
      scheduledAt: string;
    };
  }>;
}

interface UpcomingAppointment {
  id: string;
  bookingReference: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  meetingUrl: string | null;
  user: {
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
    email: string;
    timezone: string;
  };
}

export default function ConsultantDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [upcomingAppointments, setUpcomingAppointments] = useState<UpcomingAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const [overviewRes, appointmentsRes] = await Promise.all([
        consultantsApi.getDashboardOverview(),
        consultantsApi.getConsultantAppointments({
          page: 1,
          limit: 5,
          status: 'PENDING,CONFIRMED',
        }),
      ]);

      setOverview(overviewRes);
      setUpcomingAppointments(appointmentsRes.items || []);
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
      setError('Failed to load dashboard data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Badge variant="warning">Pending</Badge>;
      case 'CONFIRMED':
        return <Badge variant="success">Confirmed</Badge>;
      case 'COMPLETED':
        return <Badge variant="default">Completed</Badge>;
      case 'CANCELLED':
        return <Badge variant="destructive">Cancelled</Badge>;
      case 'NO_SHOW':
        return <Badge variant="destructive">No Show</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTrend = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return ((current - previous) / previous) * 100;
  };

  const StatCard = ({
    title,
    value,
    trend,
    icon: Icon,
    currency = '',
    description,
  }: {
    title: string;
    value: number | string;
    trend?: { current: number; previous: number };
    icon: React.ComponentType<{ className?: string }>;
    currency?: string;
    description?: string;
  }) => {
    const trendValue = trend ? getTrend(trend.current, trend.previous) : null;
    const isPositive = trendValue !== null && trendValue >= 0;

    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">
            {currency && <span className="text-lg font-normal">{currency}</span>}
            {value}
          </div>
          <p className="text-xs text-muted-foreground">{description}</p>
          {trendValue !== null && (
            <div className="flex items-center gap-1 mt-2">
              {isPositive ? (
                <TrendingUp className="h-3 w-3 text-green-500" />
              ) : (
                <TrendingDown className="h-3 w-3 text-red-500" />
              )}
              <span className={cn('text-xs font-medium', isPositive ? 'text-green-500' : 'text-red-500')}>
                {Math.abs(trendValue).toFixed(1)}%
              </span>
              <span className="text-xs text-muted-foreground">vs last month</span>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-destructive">{error}</p>
        <Button onClick={fetchDashboardData} className="mt-4">
          Retry
        </Button>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  const { consultant, appointments, earnings, recentReviews } = overview;

  const handleExportCalendar = async () => {
    try {
      const result = await consultantsApi.exportCalendar();
      // Create a blob and trigger download
      const blob = new Blob([result.content], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export calendar:', err);
      alert('Failed to export calendar. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Welcome back, {user?.firstName}!</h1>
          <p className="text-muted-foreground">
            Here&apos;s an overview of your consulting practice
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={consultant.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
            {consultant.verificationStatus}
          </Badge>
          <Badge variant={consultant.isAvailable ? 'success' : 'secondary'}>
            {consultant.isAvailable ? 'Available' : 'Unavailable'}
          </Badge>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Upcoming Appointments"
          value={appointments.upcoming}
          icon={Calendar}
          description={`${appointments.pending} pending confirmation`}
        />
        <StatCard
          title="This Month"
          value={appointments.thisMonth}
          trend={{ current: appointments.thisMonth, previous: appointments.lastMonth }}
          icon={Calendar}
          description={`${appointments.lastMonth} last month`}
        />
        <StatCard
          title="Monthly Earnings"
          value={earnings.thisMonth}
          trend={{ current: earnings.thisMonth, previous: earnings.lastMonth }}
          icon={DollarSign}
          currency={`${earnings.currency} `}
          description={`Total: ${earnings.currency} ${earnings.total.toLocaleString()}`}
        />
        <StatCard
          title="Average Rating"
          value={consultant.ratingAvg.toFixed(1)}
          icon={Star}
          description={`${consultant.ratingCount} reviews • ${consultant.totalConsultations} consultations`}
        />
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Link href="/consultant/appointments" className="card-hover">
          <Card className="h-full transition-all hover:shadow-lg cursor-pointer">
            <CardContent className="flex flex-col items-center justify-center p-6 text-center">
              <Calendar className="h-10 w-10 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Manage Appointments</h3>
              <p className="text-sm text-muted-foreground">View, reschedule, or cancel</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/consultant/schedule" className="card-hover">
          <Card className="h-full transition-all hover:shadow-lg cursor-pointer">
            <CardContent className="flex flex-col items-center justify-center p-6 text-center">
              <Clock className="h-10 w-10 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Set Availability</h3>
              <p className="text-sm text-muted-foreground">Manage your weekly schedule</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/consultant/earnings" className="card-hover">
          <Card className="h-full transition-all hover:shadow-lg cursor-pointer">
            <CardContent className="flex flex-col items-center justify-center p-6 text-center">
              <DollarSign className="h-10 w-10 text-primary mb-3" />
              <h3 className="font-semibold mb-1">View Earnings</h3>
              <p className="text-sm text-muted-foreground">Track revenue & request payouts</p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/consultant/reviews" className="card-hover">
          <Card className="h-full transition-all hover:shadow-lg cursor-pointer">
            <CardContent className="flex flex-col items-center justify-center p-6 text-center">
              <Star className="h-10 w-10 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Reviews</h3>
              <p className="text-sm text-muted-foreground">Read & respond to feedback</p>
            </CardContent>
          </Card>
        </Link>
        <Button
          onClick={handleExportCalendar}
          className="card-hover h-full transition-all hover:shadow-lg cursor-pointer"
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <Card className="h-full">
            <CardContent className="flex flex-col items-center justify-center p-6 text-center">
              <Download className="h-10 w-10 text-primary mb-3" />
              <h3 className="font-semibold mb-1">Export Calendar</h3>
              <p className="text-sm text-muted-foreground">Download .ics file</p>
            </CardContent>
          </Card>
        </Button>
      </div>

      {/* Upcoming Appointments */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Upcoming Appointments</CardTitle>
            <Link href="/consultant/appointments" className="text-sm text-primary hover:underline">
              View all <ArrowRight className="h-3 w-3 inline" />
            </Link>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : upcomingAppointments.length === 0 ? (
              <div className="text-center py-8">
                <Calendar className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No upcoming appointments</h3>
                <p className="text-muted-foreground mb-4">
                  Your schedule is clear. Set your availability to start receiving bookings.
                </p>
                <Link href="/consultant/schedule">
                  <Button>Set Availability</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {upcomingAppointments.map((appointment) => (
                  <div
                    key={appointment.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border rounded-lg hover:bg-accent/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10">
                        <Calendar className="h-6 w-6 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">
                          {appointment.user.firstName} {appointment.user.lastName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(appointment.scheduledAt), 'MMM d, yyyy')} at{' '}
                          {format(new Date(appointment.scheduledAt), 'h:mm a')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {appointment.durationMinutes} min • {appointment.user.timezone}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {getStatusBadge(appointment.status)}
                      {appointment.meetingUrl && (
                        <Link
                          href={appointment.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button variant="outline" size="sm">
                            Join Meeting
                          </Button>
                        </Link>
                      )}
                      <Link href={`/consultant/appointments/${appointment.id}`}>
                        <Button variant="ghost" size="sm">
                          Details
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Reviews */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Reviews</CardTitle>
            <Link href="/consultant/reviews" className="text-sm text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {recentReviews.length === 0 ? (
              <div className="text-center py-8">
                <Star className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No reviews yet</h3>
                <p className="text-muted-foreground text-sm">
                  Complete consultations to start receiving reviews
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {recentReviews.slice(0, 3).map((review) => (
                  <div key={review.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={review.user.avatarUrl || undefined} alt={review.user.firstName} />
                          <AvatarFallback>
                            {review.user.firstName[0]}{review.user.lastName[0]}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-sm">
                          {review.user.firstName} {review.user.lastName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                        <span className="font-semibold">{review.rating}</span>
                      </div>
                    </div>
                    {review.title && (
                      <p className="font-medium text-sm">{review.title}</p>
                    )}
                    {review.comment && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {review.comment}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(review.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}