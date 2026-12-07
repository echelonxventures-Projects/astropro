'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { consultantsApi, appointmentsApi } from '@/lib/api';
import type { Consultant, ConsultantAvailability } from '@/lib/api/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Star,
  MapPin,
  Calendar,
  Clock,
  Languages,
  Award,
  CheckCircle,
  XCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  DollarSign,
  Shield,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils/cn';
import { format, startOfDay, endOfDay, addDays, isSameDay, isBefore, isAfter } from 'date-fns';
import { useAuth } from '@/components/providers/auth-provider';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
];

interface TimeSlot {
  time: string;
  available: boolean;
  booked: boolean;
}

export default function ConsultantProfile() {
  const params = useParams();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const consultantId = params.id as string;

  const [consultant, setConsultant] = useState<Consultant | null>(null);
  const [availability, setAvailability] = useState<Record<string, TimeSlot[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [showBookingDialog, setShowBookingDialog] = useState(false);
  const [notes, setNotes] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [currentWeek, setCurrentWeek] = useState<Date>(new Date());

  useEffect(() => {
    fetchConsultant();
  }, [consultantId]);

  useEffect(() => {
    if (consultant) {
      fetchAvailability();
    }
  }, [consultant, selectedDate]);

  const fetchConsultant = async () => {
    try {
      const data = await consultantsApi.findById(consultantId);
      setConsultant(data);
    } catch (error) {
      console.error('Failed to fetch consultant:', error);
      toast({
        title: 'Error',
        description: 'Failed to load consultant profile',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchAvailability = async () => {
    if (!consultant) return;
    try {
      const startDate = startOfDay(selectedDate);
      const endDate = endOfDay(addDays(selectedDate, 6));
      const data = await consultantsApi.getAvailability(
        consultantId,
        startDate.toISOString(),
        endDate.toISOString(),
        Intl.DateTimeFormat().resolvedOptions().timeZone
      );

      const slotsByDate: Record<string, TimeSlot[]> = {};
      data.slots.forEach((slot) => {
        const dateKey = format(new Date(slot.start), 'yyyy-MM-dd');
        if (!slotsByDate[dateKey]) slotsByDate[dateKey] = [];
        slotsByDate[dateKey].push({
          time: format(new Date(slot.start), 'HH:mm'),
          available: !slot.isBooked,
          booked: slot.isBooked,
        });
      });
      setAvailability(slotsByDate);
    } catch (error) {
      console.error('Failed to fetch availability:', error);
    }
  };

  const handleBooking = async () => {
    if (!user) {
      router.push(`/login?callbackUrl=/consultants/${consultantId}`);
      return;
    }
    if (!selectedSlot) return;

    try {
      setIsBooking(true);
      const scheduledAt = new Date(selectedDate);
      const [hours, minutes] = selectedSlot.split(':');
      scheduledAt.setHours(parseInt(hours), parseInt(minutes), 0, 0);

      await appointmentsApi.create({
        consultantId,
        scheduledAt: scheduledAt.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        notes: notes || undefined,
      });

      toast({
        title: 'Success',
        description: 'Appointment booked successfully!',
      });
      setShowBookingDialog(false);
      setSelectedSlot(null);
      setNotes('');
      router.push('/user');
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({
        title: 'Error',
        description: err.data?.message || 'Failed to book appointment',
        variant: 'destructive',
      });
    } finally {
      setIsBooking(false);
    }
  };

  const getWeekDays = (date: Date) => {
    const start = startOfDay(date);
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1); // Monday first
    const monday = new Date(start.setDate(diff));
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  };

  const weekDays = getWeekDays(currentWeek);

  const domainColors: Record<string, string> = {
    LEGAL: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100',
    ASTROLOGY: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-100',
    MEDICAL: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100',
    EDUCATION: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100',
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!consultant) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">Consultant not found</h2>
          <Button onClick={() => router.push('/consultants')}>Browse Consultants</Button>
        </div>
      </div>
    );
  }

  const dayAvailability = availability[format(selectedDate, 'yyyy-MM-dd')] || [];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="text-lg font-semibold">
            Consultancy Platform
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/consultants" className="hover:underline">
              Consultants
            </Link>
            <Link href="/login" className="hover:underline">
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl flex-1 px-4 py-8 w-full">
        <div className="w-full">
          <div className="mb-8">
            <Link href="/consultants" className="text-sm text-muted-foreground hover:underline mb-4 inline-block">
              ← Back to Consultants
            </Link>
            <div className="flex flex-col md:flex-row gap-8">
              <Avatar className="h-32 w-32 flex-shrink-0">
                <AvatarImage src={consultant.avatarUrl || undefined} alt={consultant.displayName} />
                <AvatarFallback className="text-4xl">
                  {consultant.displayName[0]}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <h1 className="text-3xl font-bold">{consultant.displayName}</h1>
                  <Badge variant="outline" className={cn(domainColors[consultant.domain], 'whitespace-nowrap')}>
                    {consultant.domain}
                  </Badge>
                  {consultant.verificationStatus === 'VERIFIED' && (
                    <Badge variant="success" className="flex items-center gap-1">
                      <Shield className="h-3 w-3" />
                      Verified
                    </Badge>
                  )}
                  {consultant.verificationStatus === 'PENDING' && (
                    <Badge variant="warning">Pending Verification</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground mb-4">
                  <div className="flex items-center gap-1">
                    <Star className="h-4 w-4 text-yellow-500 fill-current" />
                    <span>{consultant.ratingAvg.toFixed(1)} ({consultant.reviewCount} reviews)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    <span>{consultant.timezone}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <DollarSign className="h-4 w-4" />
                    <span>{consultant.pricePerMinute} {consultant.currency}/min</span>
                  </div>
                </div>
                <p className="text-muted-foreground">{consultant.bio || 'No description available'}</p>
              </div>
            </div>
          </div>

          <Tabs defaultValue="about" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="about">About</TabsTrigger>
              <TabsTrigger value="schedule">Schedule</TabsTrigger>
              <TabsTrigger value="specialties">Specialties</TabsTrigger>
              <TabsTrigger value="reviews">Reviews</TabsTrigger>
            </TabsList>

            <TabsContent value="about" className="mt-6">
              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>About</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{consultant.bio || 'No description available'}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Details</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-3">
                      <Languages className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Languages</p>
                        <p>{consultant.languages.join(', ') || 'Not specified'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <MapPin className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Timezone</p>
                        <p>{consultant.timezone}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Award className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <p className="text-sm text-muted-foreground">Rating</p>
                        <p className="flex items-center gap-1">
                          <Star className="h-4 w-4 text-yellow-500 fill-current" />
                          <span>{consultant.ratingAvg.toFixed(1)}</span>
                          <span className="text-muted-foreground">({consultant.reviewCount} reviews)</span>
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="schedule" className="mt-6">
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                      <CardTitle>Available Slots</CardTitle>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setCurrentWeek(addDays(currentWeek, -7))}>
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <span className="text-sm font-medium">
                          {format(weekDays[0], 'MMM d')} - {format(weekDays[6], 'MMM d, yyyy')}
                        </span>
                        <Button variant="outline" size="sm" onClick={() => setCurrentWeek(addDays(currentWeek, 7))}>
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left p-2 font-medium">Time</th>
                              {weekDays.map((day) => (
                                <th key={day.toISOString()} className="text-center p-2 font-medium">
                                  <div className="text-xs text-muted-foreground">{format(day, 'EEE')}</div>
                                  <div className={cn('font-medium', isSameDay(day, new Date()) && 'text-primary')}>
                                    {format(day, 'd')}
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {TIME_SLOTS.map((time) => (
                              <tr key={time} className="border-b">
                                <td className="p-2 text-sm text-muted-foreground">{format(new Date(`2000-01-01T${time}`), 'h:mm a')}</td>
                                {weekDays.map((day) => {
                                  const dateKey = format(day, 'yyyy-MM-dd');
                                  const daySlots = availability[dateKey] || [];
                                  const slot = daySlots.find((s) => s.time === time);
                                  const isPast = isBefore(day, startOfDay(new Date())) || (isSameDay(day, new Date()) && isBefore(new Date(`2000-01-01T${time}`), new Date()));

                                  return (
                                    <td key={day.toISOString()} className="p-1 text-center">
                                      <button
                                        onClick={() => !isPast && slot?.available && (setSelectedDate(day), setSelectedSlot(time), setShowBookingDialog(true))}
                                        disabled={isPast || !slot?.available}
                                        className={cn(
                                          'w-full h-8 rounded text-xs transition-colors',
                                          isPast ? 'bg-muted text-muted-foreground/50 cursor-not-allowed' :
                                          slot?.booked ? 'bg-destructive/10 text-destructive cursor-not-allowed' :
                                          slot?.available ? 'bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer' :
                                          'bg-muted text-muted-foreground/50 cursor-not-allowed'
                                        )}
                                      >
                                        {slot?.booked ? 'Booked' : slot?.available ? 'Available' : '—'}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Book Appointment</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Selected Date</Label>
                      <p className="font-medium">{format(selectedDate, 'EEEE, MMMM d, yyyy')}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Selected Time</Label>
                      <p className="font-medium">{selectedSlot ? format(new Date(`2000-01-01T${selectedSlot}`), 'h:mm a') : 'Not selected'}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Duration</Label>
                      <Select value="30" onValueChange={() => {}}>
                        <SelectTrigger>
                          <SelectValue placeholder="30 minutes" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="30">30 minutes</SelectItem>
                          <SelectItem value="60">60 minutes</SelectItem>
                          <SelectItem value="90">90 minutes</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="price">Estimated Price</Label>
                      <p className="text-2xl font-bold text-primary">
                        {consultant.pricePerMinute * 30} {consultant.currency}
                      </p>
                    </div>
                    <Button
                      className="w-full"
                      onClick={() => setShowBookingDialog(true)}
                      disabled={!selectedSlot || !user}
                    >
                      {user ? 'Proceed to Booking' : 'Sign in to Book'}
                    </Button>
                    {!user && (
                      <p className="text-center text-sm text-muted-foreground">
                        <Link href={`/login?callbackUrl=/consultants/${consultantId}`} className="underline">
                          Sign in
                        </Link> or <Link href={`/register?callbackUrl=/consultants/${consultantId}`} className="underline"> create an account </Link> to book
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="specialties" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Areas of Expertise</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {consultant.specialties.map((specialty) => (
                      <Badge key={specialty} variant="secondary">{specialty}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="reviews" className="mt-6">
              <Card>
                <CardContent className="py-12 text-center">
                  <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Reviews coming soon</h3>
                  <p className="text-muted-foreground">
                    Consultant reviews and ratings will be displayed here
                  </p>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {showBookingDialog && (
        <Dialog open={showBookingDialog} onOpenChange={setShowBookingDialog}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Confirm Booking</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Consultant</Label>
                <p className="font-medium">{consultant.displayName}</p>
              </div>
              <div className="space-y-2">
                <Label>Date & Time</Label>
                <p className="font-medium">
                  {format(selectedDate, 'EEEE, MMMM d, yyyy')} at {selectedSlot ? format(new Date(`2000-01-01T${selectedSlot}`), 'h:mm a') : 'TBD'}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Duration</Label>
                <p className="font-medium">30 minutes</p>
              </div>
              <div className="space-y-2">
                <Label>Price</Label>
                <p className="text-2xl font-bold text-primary">
                  {consultant.pricePerMinute * 30} {consultant.currency}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  placeholder="Any specific topics or questions..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowBookingDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleBooking} disabled={isBooking}>
                {isBooking ? 'Booking...' : 'Confirm Booking'}
              </Button>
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

import Link from 'next/link';