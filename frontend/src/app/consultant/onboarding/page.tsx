'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { consultantsApi } from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from '@/components/ui/toast';
import { useToast } from '@/components/ui/use-toast';
import { ArrowLeft, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';

const DOMAINS = [
  { value: 'LEGAL', label: 'Legal' },
  { value: 'ASTROLOGY', label: 'Astrology' },
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'EDUCATION', label: 'Education' },
] as const;

const SPECIALTIES_BY_DOMAIN: Record<string, string[]> = {
  LEGAL: ['Corporate Law', 'Family Law', 'Criminal Law', 'Intellectual Property', 'Immigration Law', 'Tax Law', 'Real Estate Law', 'Employment Law'],
  ASTROLOGY: ['Vedic Astrology', 'Western Astrology', 'Horoscope Reading', 'Palmistry', 'Numerology', 'Tarot Reading', 'Vastu Shastra', 'Gemstone Consultation'],
  MEDICAL: ['General Medicine', 'Cardiology', 'Dermatology', 'Psychiatry', 'Pediatrics', 'Gynecology', 'Orthopedics', 'Neurology'],
  EDUCATION: ['Career Counseling', 'Study Abroad', 'Test Preparation', 'Skill Development', 'Language Learning', 'Academic Tutoring', 'Professional Certification', 'Mentorship'],
};

const LANGUAGES = [
  'English', 'Hindi', 'Spanish', 'French', 'German', 'Mandarin', 'Japanese', 'Korean', 'Arabic', 'Portuguese', 'Russian', 'Italian', 'Bengali', 'Tamil', 'Telugu', 'Marathi',
];

const TIMEZONES = [
  'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
  'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Shanghai',
  'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Australia/Sydney', 'Pacific/Auckland',
];

const CURRENCIES = [
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'INR', label: 'INR (₹)' },
];

interface FormData {
  displayName: string;
  bio: string;
  domain: string;
  specialties: string[];
  languages: string[];
  pricePerMinute: string;
  currency: string;
  timezone: string;
  documents: File[];
}

interface FormErrors {
  displayName?: string;
  bio?: string;
  domain?: string;
  specialties?: string;
  languages?: string;
  pricePerMinute?: string;
  currency?: string;
  timezone?: string;
}

export default function ConsultantOnboarding() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formData, setFormData] = useState<FormData>({
    displayName: '',
    bio: '',
    domain: '',
    specialties: [],
    languages: [],
    pricePerMinute: '',
    currency: 'USD',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    documents: [],
  });

  const validateStep = (currentStep: number): boolean => {
    const newErrors: FormErrors = {};

    if (currentStep === 1) {
      if (!formData.displayName.trim()) newErrors.displayName = 'Display name is required';
      if (!formData.bio.trim()) newErrors.bio = 'Bio is required';
      if (formData.bio.trim().length < 50) newErrors.bio = 'Bio must be at least 50 characters';
      if (!formData.domain) newErrors.domain = 'Please select a domain';
    }

    if (currentStep === 2) {
      if (formData.specialties.length === 0) newErrors.specialties = 'Select at least one specialty';
      if (formData.languages.length === 0) newErrors.languages = 'Select at least one language';
      if (!formData.pricePerMinute || parseFloat(formData.pricePerMinute) <= 0) {
        newErrors.pricePerMinute = 'Enter a valid price per minute';
      }
      if (!formData.currency) newErrors.currency = 'Select a currency';
    }

    if (currentStep === 3) {
      if (!formData.timezone) newErrors.timezone = 'Select a timezone';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateStep(step)) return;

    try {
      setIsSubmitting(true);
      await consultantsApi.create({
        displayName: formData.displayName,
        bio: formData.bio,
        domain: formData.domain as 'LEGAL' | 'ASTROLOGY' | 'MEDICAL' | 'EDUCATION',
        specialties: formData.specialties,
        languages: formData.languages,
        pricePerMinute: parseFloat(formData.pricePerMinute),
        currency: formData.currency,
        timezone: formData.timezone,
        documents: [],
      });

      toast({
        title: 'Application Submitted!',
        description: 'Your consultant application has been submitted. Verification takes 2-5 business days.',
      });
      router.push('/user');
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({
        title: 'Error',
        description: err.data?.message || 'Failed to submit application',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(prev + 1, 4));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleInputChange = (field: keyof FormData, value: string | string[] | File[]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const toggleSpecialty = (specialty: string) => {
    const newSpecialties = formData.specialties.includes(specialty)
      ? formData.specialties.filter((s) => s !== specialty)
      : [...formData.specialties, specialty];
    handleInputChange('specialties', newSpecialties);
  };

  const toggleLanguage = (language: string) => {
    const newLanguages = formData.languages.includes(language)
      ? formData.languages.filter((l) => l !== language)
      : [...formData.languages, language];
    handleInputChange('languages', newLanguages);
  };

  const availableSpecialties = formData.domain ? SPECIALTIES_BY_DOMAIN[formData.domain] || [] : [];

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return null; // Middleware will redirect
  }

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <header className="border-b">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
            <Link href="/" className="text-lg font-semibold">
              Consultancy Platform
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/user" className="text-sm hover:underline">
                Back to Dashboard
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl flex-1 px-4 py-8 w-full">
          <div className="w-full">
            <div className="mb-8">
              <Link href="/user" className="flex items-center gap-2 text-sm text-muted-foreground hover:underline mb-4">
                <ArrowLeft className="h-4 w-4" />
                Back to Dashboard
              </Link>
              <h1 className="text-3xl font-bold">Become a Consultant</h1>
              <p className="text-muted-foreground mt-2">
                Join our platform and share your expertise with clients worldwide
              </p>
            </div>

            <div className="mb-8">
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4].map((stepNum) => (
                  <div key={stepNum} className="flex items-center gap-2">
                    <div
                      className={cn(
                        'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
                        stepNum < step
                          ? 'bg-primary text-primary-foreground'
                          : stepNum === step
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {stepNum < step ? <CheckCircle className="h-5 w-5" /> : stepNum}
                    </div>
                    {stepNum < 4 && (
                      <div
                        className={cn(
                          'w-16 h-0.5',
                          stepNum < step ? 'bg-primary' : 'bg-muted'
                        )}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex justify-center gap-8 mt-4 text-sm text-muted-foreground">
                <span className={cn(step === 1 && 'text-foreground font-medium')}>Basic Info</span>
                <span className={cn(step === 2 && 'text-foreground font-medium')}>Expertise</span>
                <span className={cn(step === 3 && 'text-foreground font-medium')}>Settings</span>
                <span className={cn(step === 4 && 'text-foreground font-medium')}>Review</span>
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Step {step} of 4</CardTitle>
                <CardDescription>
                  {step === 1 && 'Tell us about yourself'}
                  {step === 2 && 'Define your expertise and pricing'}
                  {step === 3 && 'Configure your availability and preferences'}
                  {step === 4 && 'Review and submit your application'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {step === 1 && (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="displayName">Display Name *</Label>
                        <Input
                          id="displayName"
                          value={formData.displayName}
                          onChange={(e) => handleInputChange('displayName', e.target.value)}
                          placeholder="Dr. John Smith"
                          className={errors.displayName ? 'border-destructive focus:ring-destructive' : ''}
                        />
                        {errors.displayName && <p className="text-sm text-destructive">{errors.displayName}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bio">Professional Bio *</Label>
                        <Textarea
                          id="bio"
                          value={formData.bio}
                          onChange={(e) => handleInputChange('bio', e.target.value)}
                          placeholder="Describe your experience, qualifications, and approach..."
                          rows={6}
                          className={errors.bio ? 'border-destructive focus:ring-destructive' : ''}
                        />
                        {errors.bio && <p className="text-sm text-destructive">{errors.bio}</p>}
                        <p className="text-xs text-muted-foreground">
                          {formData.bio.length}/500 characters (minimum 50)
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>Domain *</Label>
                        <Select
                          value={formData.domain}
                          onValueChange={(value) => {
                            handleInputChange('domain', value);
                            handleInputChange('specialties', []);
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select your domain" />
                          </SelectTrigger>
                          <SelectContent>
                            {DOMAINS.map((domain) => (
                              <SelectItem key={domain.value} value={domain.value}>
                                {domain.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {errors.domain && <p className="text-sm text-destructive">{errors.domain}</p>}
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Label>Specialties *</Label>
                        <div className="flex flex-wrap gap-2">
                          {availableSpecialties.map((specialty) => (
                            <button
                              key={specialty}
                              type="button"
                              onClick={() => toggleSpecialty(specialty)}
                              className={cn(
                                'px-3 py-1.5 rounded-full text-sm border transition-colors',
                                formData.specialties.includes(specialty)
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-input bg-background hover:bg-accent'
                              )}
                            >
                              {specialty}
                            </button>
                          ))}
                        </div>
                        {errors.specialties && <p className="text-sm text-destructive">{errors.specialties}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label>Languages *</Label>
                        <div className="flex flex-wrap gap-2">
                          {LANGUAGES.map((language) => (
                            <button
                              key={language}
                              type="button"
                              onClick={() => toggleLanguage(language)}
                              className={cn(
                                'px-3 py-1.5 rounded-full text-sm border transition-colors',
                                formData.languages.includes(language)
                                  ? 'border-primary bg-primary/10 text-primary'
                                  : 'border-input bg-background hover:bg-accent'
                              )}
                            >
                              {language}
                            </button>
                          ))}
                        </div>
                        {errors.languages && <p className="text-sm text-destructive">{errors.languages}</p>}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="pricePerMinute">Price per Minute *</Label>
                          <Input
                            id="pricePerMinute"
                            type="number"
                            min="1"
                            step="1"
                            value={formData.pricePerMinute}
                            onChange={(e) => handleInputChange('pricePerMinute', e.target.value)}
                            placeholder="50"
                            className={errors.pricePerMinute ? 'border-destructive focus:ring-destructive' : ''}
                          />
                          {errors.pricePerMinute && <p className="text-sm text-destructive">{errors.pricePerMinute}</p>}
                        </div>
                        <div className="space-y-2">
                          <Label>Currency *</Label>
                          <Select
                            value={formData.currency}
                            onValueChange={(value) => handleInputChange('currency', value)}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select currency" />
                            </SelectTrigger>
                            <SelectContent>
                              {CURRENCIES.map((currency) => (
                                <SelectItem key={currency.value} value={currency.value}>
                                  {currency.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {errors.currency && <p className="text-sm text-destructive">{errors.currency}</p>}
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Label>Timezone *</Label>
                        <Select
                          value={formData.timezone}
                          onValueChange={(value) => handleInputChange('timezone', value)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select timezone" />
                          </SelectTrigger>
                          <SelectContent>
                            {TIMEZONES.map((tz) => (
                              <SelectItem key={tz} value={tz}>
                                {tz}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {errors.timezone && <p className="text-sm text-destructive">{errors.timezone}</p>}
                      </div>
                      <div className="space-y-2">
                        <Label>Availability Schedule</Label>
                        <p className="text-sm text-muted-foreground">
                          You can configure your weekly availability after your application is approved.
                        </p>
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div className="space-y-6">
                      <div className="space-y-4">
                        <h3 className="font-semibold">Basic Information</h3>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Display Name</dt>
                            <dd className="font-medium">{formData.displayName}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Domain</dt>
                            <dd className="font-medium capitalize">{formData.domain.toLowerCase()}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Bio</dt>
                            <dd className="font-medium max-w-xs truncate">{formData.bio}</dd>
                          </div>
                        </dl>
                      </div>
                      <div className="space-y-4 border-t pt-4">
                        <h3 className="font-semibold">Expertise & Pricing</h3>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Specialties</dt>
                            <dd className="font-medium">{formData.specialties.join(', ')}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Languages</dt>
                            <dd className="font-medium">{formData.languages.join(', ')}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Price</dt>
                            <dd className="font-medium">{formData.pricePerMinute} {formData.currency}/min</dd>
                          </div>
                        </dl>
                      </div>
                      <div className="space-y-4 border-t pt-4">
                        <h3 className="font-semibold">Settings</h3>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Timezone</dt>
                            <dd className="font-medium">{formData.timezone}</dd>
                          </div>
                        </dl>
                      </div>
                      <div className="p-4 bg-muted rounded-lg">
                        <p className="text-sm text-muted-foreground">
                          By submitting this application, you agree to our
                          <a href="#" className="underline">Terms of Service</a> and
                          <a href="#" className="underline">Consultant Agreement</a>.
                          Your application will be reviewed within 2-5 business days.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between pt-4 border-t">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleBack}
                      disabled={step === 1}
                    >
                      Back
                    </Button>
                    <div className="flex gap-2">
                      {step < 4 && (
                        <Button type="button" onClick={handleNext}>
                          Next
                        </Button>
                      )}
                      {step === 4 && (
                        <Button type="submit" disabled={isSubmitting}>
                          {isSubmitting ? 'Submitting...' : 'Submit Application'}
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </main>

        <footer className="border-t py-6 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} Consultancy Platform
        </footer>
      </div>
      <ToastViewport />
    </ToastProvider>
  );
}