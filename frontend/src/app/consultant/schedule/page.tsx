'use client';

import { useEffect, useState } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Calendar,
  Plus,
  Trash2,
  Edit,
  Clock,
  Check,
  X,
  Loader2,
} from 'lucide-react';
import { format, parseISO, startOfWeek, endOfWeek, addDays, isSameDay } from 'date-fns';
import { cn } from '@/lib/utils/cn';

const DAYS_OF_WEEK = [
  { key: 0, label: 'Sunday', short: 'Sun' },
  { key: 1, label: 'Monday', short: 'Mon' },
  { key: 2, label: 'Tuesday', short: 'Tue' },
  { key: 3, label: 'Wednesday', short: 'Wed' },
  { key: 4, label: 'Thursday', short: 'Thu' },
  { key: 5, label: 'Friday', short: 'Fri' },
  { key: 6, label: 'Saturday', short: 'Sat' },
];

interface AvailabilitySlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

interface AvailabilityException {
  date: string;
  isAvailable: boolean;
  reason?: string;
}

interface ConsultantAvailabilityResponse {
  availability: AvailabilitySlot[];
  exceptions: AvailabilityException[];
}

export default function SchedulePage() {
  const { user } = useAuth();
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [exceptions, setExceptions] = useState<AvailabilityException[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editIsAvailable, setEditIsAvailable] = useState(true);
  const [newExceptionDate, setNewExceptionDate] = useState('');
  const [newExceptionReason, setNewExceptionReason] = useState('');
  const [newExceptionIsAvailable, setNewExceptionIsAvailable] = useState(false);

  useEffect(() => {
    fetchAvailability();
  }, []);

  const fetchAvailability = async () => {
    try {
      setIsLoading(true);
      // Try to fetch from consultant-specific endpoint (if available)
      try {
        const response = await consultantsApi.getConsultantAvailability(user?.consultant?.id || '');
        setAvailability(response.availability || []);
        setExceptions(response.exceptions || []);
      } catch {
        // Fallback: initialize with empty data if endpoint doesn't exist
        setAvailability([]);
        setExceptions([]);
      }
    } catch (err) {
      console.error('Failed to fetch availability:', err);
      setError('Failed to load schedule. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveAvailability = async () => {
    try {
      setIsSaving(true);
      setError(null);
      await consultantsApi.updateAvailability(user?.consultant?.id || '', availability, exceptions);
      setSuccess('Schedule saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to save availability:', err);
      setError('Failed to save schedule. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const getDayAvailability = (dayOfWeek: number) => {
    return availability.find(a => a.dayOfWeek === dayOfWeek);
  };

  const toggleDayAvailability = (dayOfWeek: number) => {
    const existing = getDayAvailability(dayOfWeek);
    if (existing) {
      setAvailability(availability.map(a =>
        a.dayOfWeek === dayOfWeek ? { ...a, isAvailable: !a.isAvailable } : a
      ));
    } else {
      setAvailability([...availability, { dayOfWeek, startTime: '09:00', endTime: '17:00', isAvailable: true }]);
    }
  };

  const startEditing = (dayOfWeek: number) => {
    const dayAvail = getDayAvailability(dayOfWeek);
    setEditingDay(dayOfWeek);
    if (dayAvail) {
      setEditStartTime(dayAvail.startTime);
      setEditEndTime(dayAvail.endTime);
      setEditIsAvailable(dayAvail.isAvailable);
    } else {
      setEditStartTime('09:00');
      setEditEndTime('17:00');
      setEditIsAvailable(true);
    }
  };

  const saveEdit = () => {
    if (editingDay !== null) {
      const existingIndex = availability.findIndex(a => a.dayOfWeek === editingDay);
      const newSlot = {
        dayOfWeek: editingDay,
        startTime: editStartTime,
        endTime: editEndTime,
        isAvailable: editIsAvailable,
      };
      if (existingIndex >= 0) {
        const newAvailability = [...availability];
        newAvailability[existingIndex] = newSlot;
        setAvailability(newAvailability);
      } else {
        setAvailability([...availability, newSlot]);
      }
      setEditingDay(null);
    }
  };

  const removeDay = (dayOfWeek: number) => {
    setAvailability(availability.filter(a => a.dayOfWeek !== dayOfWeek));
  };

  const addException = () => {
    if (!newExceptionDate) return;
    setExceptions([
      ...exceptions,
      {
        date: newExceptionDate,
        isAvailable: newExceptionIsAvailable,
        reason: newExceptionReason,
      },
    ]);
    setNewExceptionDate('');
    setNewExceptionReason('');
    setNewExceptionIsAvailable(false);
  };

  const removeException = (index: number) => {
    setExceptions(exceptions.filter((_, i) => i !== index));
  };

  const formatTime = (time: string) => {
    try {
      return format(parseISO(`2000-01-01T${time}`), 'h:mm a');
    } catch {
      return time;
    }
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
          <h1 className="text-3xl font-bold">Schedule & Availability</h1>
          <p className="text-muted-foreground">
            Manage your weekly availability and set exceptions for holidays or time off
          </p>
        </div>
        <Button onClick={handleSaveAvailability} disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            'Save Schedule'
          )}
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-destructive">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-success bg-success/10 p-4 text-success">
          {success}
        </div>
      )}

      <Tabs defaultValue="weekly" className="space-y-4">
        <TabsList>
          <TabsTrigger value="weekly">Weekly Schedule</TabsTrigger>
          <TabsTrigger value="exceptions">Exceptions</TabsTrigger>
        </TabsList>

        <TabsContent value="weekly">
          <Card>
            <CardHeader>
              <CardTitle>Weekly Availability</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {DAYS_OF_WEEK.map((day) => {
                  const dayAvail = getDayAvailability(day.key);
                  const isEditing = editingDay === day.key;

                  return (
                    <div
                      key={day.key}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center gap-4 p-4 border rounded-lg',
                        dayAvail?.isAvailable ? 'bg-green-50 border-green-200' : 'bg-muted/30'
                      )}
                    >
                      <div className="flex items-center gap-4 min-w-[140px]">
                        <Badge variant={dayAvail?.isAvailable ? 'success' : 'secondary'} className="w-24 text-center">
                          {dayAvail?.isAvailable ? 'Available' : 'Unavailable'}
                        </Badge>
                        <span className="font-medium w-20">{day.label}</span>
                      </div>

                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-4">
                          <div className="flex items-center gap-2">
                            <label className="text-sm text-muted-foreground">From</label>
                            <input
                              type="time"
                              value={editStartTime}
                              onChange={(e) => setEditStartTime(e.target.value)}
                              className="w-32 px-2 py-1 border rounded bg-background"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-sm text-muted-foreground">To</label>
                            <input
                              type="time"
                              value={editEndTime}
                              onChange={(e) => setEditEndTime(e.target.value)}
                              className="w-32 px-2 py-1 border rounded bg-background"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              id={`available-${day.key}`}
                              checked={editIsAvailable}
                              onChange={(e) => setEditIsAvailable(e.target.checked)}
                              className="h-4 w-4"
                            />
                            <label htmlFor={`available-${day.key}`} className="text-sm">
                              Available
                            </label>
                          </div>
                          <Button variant="default" size="sm" onClick={saveEdit}>
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingDay(null)}>
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : dayAvail ? (
                        <div className="flex flex-1 items-center gap-4">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Clock className="h-4 w-4" />
                            <span>{formatTime(dayAvail.startTime)} - {formatTime(dayAvail.endTime)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" onClick={() => startEditing(day.key)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => removeDay(day.key)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-1 items-center gap-4">
                          <span className="text-sm text-muted-foreground">No hours set</span>
                          <Button variant="outline" size="sm" onClick={() => startEditing(day.key)}>
                            <Plus className="h-4 w-4 mr-1" />
                            Add Hours
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="exceptions">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Schedule Exceptions</CardTitle>
              <div className="flex items-center gap-4">
                <input
                  type="date"
                  value={newExceptionDate}
                  onChange={(e) => setNewExceptionDate(e.target.value)}
                  className="px-2 py-1 border rounded bg-background w-40"
                />
                <input
                  type="text"
                  placeholder="Reason (optional)"
                  value={newExceptionReason}
                  onChange={(e) => setNewExceptionReason(e.target.value)}
                  className="px-2 py-1 border rounded bg-background w-48"
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={newExceptionIsAvailable}
                    onChange={(e) => setNewExceptionIsAvailable(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Available
                </label>
                <Button onClick={addException} disabled={!newExceptionDate}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Exception
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {exceptions.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No exceptions configured. Add holidays, vacation days, or special availability.
                </p>
              ) : (
                <div className="space-y-2">
                  {exceptions.map((exception, index) => (
                    <div
                      key={index}
                      className={cn(
                        'flex flex-col sm:flex-row sm:items-center gap-4 p-4 border rounded-lg',
                        exception.isAvailable ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
                      )}
                    >
                      <div className="flex items-center gap-4 min-w-[140px]">
                        <Badge variant={exception.isAvailable ? 'success' : 'destructive'}>
                          {exception.isAvailable ? 'Available' : 'Unavailable'}
                        </Badge>
                        <span className="font-medium">
                          {format(parseISO(exception.date), 'MMM d, yyyy (EEEE)')}
                        </span>
                      </div>
                      <div className="flex-1 text-sm text-muted-foreground">
                        {exception.reason || 'No reason provided'}
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => removeException(index)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}