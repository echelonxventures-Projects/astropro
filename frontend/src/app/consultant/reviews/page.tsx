'use client';

import { useEffect, useState } from 'react';
import { consultantsApi } from '@/lib/api';
import type { PaginatedResponse } from '@/lib/api/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Star,
  Loader2,
  Send,
  AlertCircle,
  CheckCircle,
  MessageSquare,
  Filter,
  X,
} from 'lucide-react';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { cn } from '@/lib/utils/cn';

interface Review {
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
  response?: {
    comment: string;
    createdAt: string;
  };
}


interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  ratingDistribution: Record<number, number>;
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');

  useEffect(() => {
    fetchReviews();
  }, [pagination.page, filterRating]);

  const fetchReviews = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const params: { page: number; limit: number; rating?: number } = {
        page: pagination.page,
        limit: pagination.limit,
      };
      if (filterRating !== null) params.rating = filterRating;

      const response = await consultantsApi.getConsultantReviews(params);
      setReviews(response.items);
      setPagination(prev => ({
        ...prev,
        total: response.total,
        totalPages: response.totalPages,
      }));

      // Calculate stats from all reviews (not just filtered)
      if (pagination.page === 1 && !filterRating) {
        calculateStats(response.items);
      }
    } catch (err) {
      console.error('Failed to fetch reviews:', err);
      setError('Failed to load reviews. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const calculateStats = (reviewItems: Review[]) => {
    if (reviewItems.length === 0) {
      setStats({ averageRating: 0, totalReviews: 0, ratingDistribution: {} });
      return;
    }

    const total = reviewItems.reduce((sum, r) => sum + r.rating, 0);
    const average = total / reviewItems.length;

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    reviewItems.forEach(r => {
      distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    });

    setStats({
      averageRating: average,
      totalReviews: reviewItems.length,
      ratingDistribution: distribution,
    });
  };

  const handleSubmitResponse = async (reviewId: string) => {
    if (!responseText.trim()) return;

    try {
      await consultantsApi.respondToReview(reviewId, responseText);
      setReviews(reviews.map(r =>
        r.id === reviewId
          ? { ...r, response: { comment: responseText, createdAt: new Date().toISOString() } }
          : r
      ));
      setRespondingTo(null);
      setResponseText('');
    } catch (err) {
      console.error('Failed to submit response:', err);
      setError('Failed to submit response. Please try again.');
    }
  };

  const getRatingStars = (rating: number, size: 'sm' | 'md' | 'lg' = 'md') => {
    const sizes = { sm: 'h-3 w-3', md: 'h-4 w-4', lg: 'h-5 w-5' };
    return Array.from({ length: 5 }, (_, i) => (
      <Star
        key={i}
        className={cn(
          sizes[size],
          i < rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground'
        )}
      />
    ));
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
          <h1 className="text-3xl font-bold">Reviews</h1>
          <p className="text-muted-foreground">Read and respond to client feedback</p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-destructive">
          {error}
        </div>
      )}

      {/* Stats Overview */}
      {stats && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col lg:flex-row lg:items-center gap-8">
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <div className="text-5xl font-bold">{stats.averageRating.toFixed(1)}</div>
                  <div className="flex justify-center gap-1 mt-1">{getRatingStars(Math.round(stats.averageRating), 'lg')}</div>
                  <p className="text-sm text-muted-foreground mt-1">{stats.totalReviews} reviews</p>
                </div>
                <div className="hidden lg:block h-16 w-px bg-border" />
                <div className="flex flex-col gap-2">
                  {Object.entries(stats.ratingDistribution)
                    .sort(([a], [b]) => parseInt(b) - parseInt(a))
                    .map(([rating, count]) => (
                      <div key={rating} className="flex items-center gap-3">
                        <span className="text-sm font-medium w-8 text-right">{rating}★</span>
                        <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: stats.totalReviews > 0 ? `${(count / stats.totalReviews) * 100}%` : '0%' }}
                          />
                        </div>
                        <span className="text-sm text-muted-foreground w-12">{count}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm font-medium text-muted-foreground">Filter by rating:</span>
            <div className="flex items-center gap-2">
              <Button
                variant={filterRating === null ? 'default' : 'outline'}
                size="sm"
                onClick={() => { setFilterRating(null); setPagination(p => ({ ...p, page: 1 })); }}
              >
                <X className="h-3 w-3 mr-1" /> All
              </Button>
              {[5, 4, 3, 2, 1].map(rating => (
                <Button
                  key={rating}
                  variant={filterRating === rating ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => { setFilterRating(filterRating === rating ? null : rating); setPagination(p => ({ ...p, page: 1 })); }}
                  className="flex items-center gap-1"
                >
                  <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                  {rating}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reviews List */}
      <Card>
        <CardContent className="p-0">
          {reviews.length === 0 ? (
            <div className="text-center py-12">
              <Star className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No reviews found</h3>
              <p className="text-muted-foreground">
                {filterRating ? 'Try removing the rating filter' : 'Complete consultations to start receiving reviews'}
              </p>
            </div>
          ) : (
            <div className="space-y-0">
              {reviews.map((review) => (
                <div key={review.id} className="border-b last:border-0 p-6 hover:bg-accent/30 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src={review.user.avatarUrl || undefined} alt={review.user.firstName} />
                        <AvatarFallback>
                          {review.user.firstName[0]}{review.user.lastName[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{review.user.firstName} {review.user.lastName}</p>
                        <p className="text-sm text-muted-foreground">
                          {formatDistanceToNow(parseISO(review.createdAt), { addSuffix: true })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Appt: {format(parseISO(review.appointment.scheduledAt), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex gap-0.5">{getRatingStars(review.rating)}</div>
                        <Badge variant="outline">{review.rating}/5</Badge>
                      </div>

                      {review.title && (
                        <p className="font-medium mb-1">{review.title}</p>
                      )}

                      {review.comment && (
                        <p className="text-muted-foreground mb-3">{review.comment}</p>
                      )}

                      {/* Consultant Response */}
                      {review.response ? (
                        <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            <span className="text-sm font-medium text-green-800">Your Response</span>
                            <span className="text-xs text-green-600">
                              {format(parseISO(review.response.createdAt), 'MMM d, yyyy h:mm a')}
                            </span>
                          </div>
                          <p className="text-green-700">{review.response.comment}</p>
                        </div>
                      ) : (
                        <div className="mt-4">
                          {respondingTo === review.id ? (
                            <div className="space-y-2">
                              <Textarea
                                value={responseText}
                                onChange={(e) => setResponseText(e.target.value)}
                                placeholder="Write your response..."
                                rows={3}
                                className="w-full"
                              />
                              <div className="flex gap-2">
                                <Button size="sm" onClick={() => handleSubmitResponse(review.id)}>
                                  <Send className="h-3 w-3 mr-1" />
                                  Send Response
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => { setRespondingTo(null); setResponseText(''); }}>
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => { setRespondingTo(review.id); setResponseText(''); }}
                            >
                              <MessageSquare className="h-3 w-3 mr-1" />
                              Respond
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t">
              <p className="text-sm text-muted-foreground">
                Showing {(pagination.page - 1) * pagination.limit + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} reviews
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
    </div>
  );
}