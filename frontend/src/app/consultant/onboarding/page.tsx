'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { consultantsApi, documentsApi } from '@/lib/api';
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
import { ArrowLeft, Loader2, CheckCircle, AlertCircle, Upload, FileText, X, Eye, Calendar, Clock, Save, AlertTriangle } from 'lucide-react';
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

const DAYS_OF_WEEK = [
  { value: 0, label: 'Sun', fullLabel: 'Sunday' },
  { value: 1, label: 'Mon', fullLabel: 'Monday' },
  { value: 2, label: 'Tue', fullLabel: 'Tuesday' },
  { value: 3, label: 'Wed', fullLabel: 'Wednesday' },
  { value: 4, label: 'Thu', fullLabel: 'Thursday' },
  { value: 5, label: 'Fri', fullLabel: 'Friday' },
  { value: 6, label: 'Sat', fullLabel: 'Saturday' },
];

const REQUIRED_DOCUMENTS_BY_DOMAIN: Record<string, string[]> = {
  LEGAL: ['Bar License', 'Government ID', 'Professional Liability Insurance'],
  ASTROLOGY: ['Certification/Diploma', 'Government ID'],
  MEDICAL: ['Medical License', 'Board Certification', 'Government ID', 'Malpractice Insurance'],
  EDUCATION: ['Teaching Credential', 'Government ID', 'Background Check'],
};

const STEP_LABELS = ['Basic Info', 'Expertise', 'Availability', 'Documents', 'Review'] as const;

interface UploadedDocument {
  id: string;
  name: string;
  type: string;
  size: number;
  url?: string;
  file?: File;
}

interface AvailabilitySlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

interface FormData {
  displayName: string;
  bio: string;
  domain: string;
  specialties: string[];
  languages: string[];
  pricePerMinute: string;
  currency: string;
  timezone: string;
  documents: UploadedDocument[];
  availability: AvailabilitySlot[];
  acceptedTerms: boolean;
  acceptedConsultantAgreement: boolean;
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
  documents?: string;
  availability?: string;
  acceptedTerms?: string;
  acceptedConsultantAgreement?: string;
}

const STORAGE_KEY = 'consultant_onboarding_draft';

export default function ConsultantOnboarding() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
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
    availability: DAYS_OF_WEEK.map((day) => ({
      dayOfWeek: day.value,
      startTime: '09:00',
      endTime: '17:00',
      isAvailable: day.value >= 1 && day.value <= 5, // Mon-Fri by default
    })),
    acceptedTerms: false,
    acceptedConsultantAgreement: false,
  });

  // Auto-save draft to localStorage
  const saveDraft = useCallback(() => {
    const draft = {
      ...formData,
      documents: formData.documents.map((doc) => ({
        id: doc.id,
        name: doc.name,
        type: doc.type,
        size: doc.size,
        url: doc.url,
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
  }, [formData]);

  // Load draft from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setFormData((prev) => ({
          ...prev,
          ...parsed,
          documents: parsed.documents || [],
          availability: parsed.availability || formData.availability,
        }));
        toast({
          title: 'Draft Restored',
          description: 'Your previous application draft has been loaded.',
        });
      } catch {
        // Ignore parse errors
      }
    }
  }, [toast]);

  // Auto-save on form changes (debounced)
  useEffect(() => {
    const timer = setTimeout(saveDraft, 1000);
    return () => clearTimeout(timer);
  }, [formData, saveDraft]);

  // Clear draft on successful submit
  const clearDraft = () => {
    localStorage.removeItem(STORAGE_KEY);
  };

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
      const hasAvailability = formData.availability.some((a) => a.isAvailable);
      if (!hasAvailability) newErrors.availability = 'Select at least one available day';
    }

    if (currentStep === 4) {
      const requiredDocs = REQUIRED_DOCUMENTS_BY_DOMAIN[formData.domain] || [];
      const uploadedDocNames = formData.documents.map((d) => d.name.toLowerCase());
      const missingDocs = requiredDocs.filter(
        (req) => !uploadedDocNames.some((up) => up.includes(req.toLowerCase()))
      );
      if (missingDocs.length > 0) {
        newErrors.documents = `Required documents missing: ${missingDocs.join(', ')}`;
      }
      if (!formData.acceptedTerms) newErrors.acceptedTerms = 'You must accept the Terms of Service';
      if (!formData.acceptedConsultantAgreement) newErrors.acceptedConsultantAgreement = 'You must accept the Consultant Agreement';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateStep(step)) return;

    try {
      setIsSubmitting(true);

      // Upload documents first
      const documentIds: string[] = [];
      for (const doc of formData.documents) {
        if (doc.file) {
          const documentId = await uploadDocumentToS3(doc);
          documentIds.push(documentId);
        }
      }

      await consultantsApi.create({
        displayName: formData.displayName,
        bio: formData.bio,
        domain: formData.domain as 'LEGAL' | 'ASTROLOGY' | 'MEDICAL' | 'EDUCATION',
        specialties: formData.specialties,
        languages: formData.languages,
        pricePerMinute: parseFloat(formData.pricePerMinute),
        currency: formData.currency,
        timezone: formData.timezone,
        documents: documentIds,
      });

      clearDraft();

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
      setStep((prev) => Math.min(prev + 1, 5));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleInputChange = (field: keyof FormData, value: string | string[] | boolean | UploadedDocument[] | AvailabilitySlot[]) => {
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

  const handleDocumentUpload = async (files: FileList) => {
    setIsUploading(true);
    const newDocs: UploadedDocument[] = [];

    for (const file of Array.from(files)) {
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: 'File Too Large',
          description: `${file.name} exceeds 10MB limit`,
          variant: 'destructive',
        });
        continue;
      }

      const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
      if (!allowedTypes.includes(file.type)) {
        toast({
          title: 'Invalid File Type',
          description: `${file.name} must be PDF, PNG, or JPG`,
          variant: 'destructive',
        });
        continue;
      }

      const doc: UploadedDocument = {
        id: `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: file.name,
        type: file.type,
        size: file.size,
        file,
      };
      newDocs.push(doc);
    }

    handleInputChange('documents', [...formData.documents, ...newDocs]);
    setIsUploading(false);
  };

  const uploadDocumentToS3 = async (doc: UploadedDocument): Promise<string> => {
    // Get presigned URL
    const presigned = await documentsApi.getPresignedUploadUrl({
      fileName: doc.name,
      mimeType: doc.type,
      maxSize: doc.size,
    });

    // Upload directly to S3 using presigned URL
    const formData = new FormData();
    Object.entries(presigned.fields).forEach(([key, value]) => {
      formData.append(key, value);
    });
    formData.append('file', doc.file!);

    const response = await fetch(presigned.url, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.statusText}`);
    }

    // Confirm upload with backend
    await documentsApi.confirmUpload(presigned.documentId, {
      size: doc.size,
      checksum: '', // Backend will compute
    });

    return presigned.documentId;
  };

  const removeDocument = (docId: string) => {
    handleInputChange('documents', formData.documents.filter((d) => d.id !== docId));
  };

  const toggleAvailability = (dayOfWeek: number) => {
    const newAvailability = formData.availability.map((slot) =>
      slot.dayOfWeek === dayOfWeek
        ? { ...slot, isAvailable: !slot.isAvailable }
        : slot
    );
    handleInputChange('availability', newAvailability);
  };

  const updateAvailabilityTime = (dayOfWeek: number, field: 'startTime' | 'endTime', value: string) => {
    const newAvailability = formData.availability.map((slot) =>
      slot.dayOfWeek === dayOfWeek ? { ...slot, [field]: value } : slot
    );
    handleInputChange('availability', newAvailability);
  };

  const availableSpecialties = formData.domain ? SPECIALTIES_BY_DOMAIN[formData.domain] || [] : [];
  const requiredDocuments = REQUIRED_DOCUMENTS_BY_DOMAIN[formData.domain] || [];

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
                {[1, 2, 3, 4, 5].map((stepNum) => (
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
                    {stepNum < 5 && (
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
              <div className="flex justify-center gap-4 mt-4 text-sm text-muted-foreground">
                {STEP_LABELS.map((label, idx) => (
                  <span
                    key={label}
                    className={cn(
                      step === idx + 1 && 'text-foreground font-medium'
                    )}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Step {step} of 5</CardTitle>
                <CardDescription>
                  {step === 1 && 'Tell us about yourself'}
                  {step === 2 && 'Define your expertise and pricing'}
                  {step === 3 && 'Configure your weekly availability'}
                  {step === 4 && 'Upload required documents'}
                  {step === 5 && 'Review and submit your application'}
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
                        <Label>Weekly Availability Schedule</Label>
                        <p className="text-sm text-muted-foreground">
                          Set your regular weekly availability. You can adjust this after approval.
                        </p>
                      </div>
                      <div className="space-y-3">
                        {DAYS_OF_WEEK.map((day) => {
                          const slot = formData.availability.find((a) => a.dayOfWeek === day.value);
                          return (
                            <div key={day.value} className="flex items-center gap-3 p-3 border rounded-lg bg-background">
                              <div className="flex items-center gap-2 min-w-[80px]">
                                <input
                                  type="checkbox"
                                  id={`avail-${day.value}`}
                                  checked={slot?.isAvailable}
                                  onChange={() => toggleAvailability(day.value)}
                                  className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
                                />
                                <Label htmlFor={`avail-${day.value}`} className="text-sm font-medium cursor-pointer">
                                  {day.fullLabel}
                                </Label>
                              </div>
                              {slot?.isAvailable && (
                                <div className="flex items-center gap-4">
                                  <div className="flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-muted-foreground" />
                                    <Label htmlFor={`start-${day.value}`} className="text-sm text-muted-foreground">
                                      From
                                    </Label>
                                    <Input
                                      id={`start-${day.value}`}
                                      type="time"
                                      value={slot?.startTime}
                                      onChange={(e) => updateAvailabilityTime(day.value, 'startTime', e.target.value)}
                                      className="w-32"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Label htmlFor={`end-${day.value}`} className="text-sm text-muted-foreground">
                                      To
                                    </Label>
                                    <Input
                                      id={`end-${day.value}`}
                                      type="time"
                                      value={slot?.endTime}
                                      onChange={(e) => updateAvailabilityTime(day.value, 'endTime', e.target.value)}
                                      className="w-32"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {errors.availability && <p className="text-sm text-destructive">{errors.availability}</p>}
                    </div>
                  )}

                  {step === 4 && (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <Label>Required Documents *</Label>
                        <p className="text-sm text-muted-foreground">
                          Upload the required documents for your domain ({formData.domain}). All documents must be PDF, PNG, or JPG (max 10MB each).
                        </p>
                      </div>
                      <div className="space-y-3">
                        {requiredDocuments.map((docType, index) => {
                          const uploaded = formData.documents.find(
                            (d) => d.name.toLowerCase().includes(docType.toLowerCase())
                          );
                          return (
                            <div
                              key={index}
                              className={cn(
                                'flex items-center justify-between p-3 border rounded-lg',
                                uploaded ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'
                              )}
                            >
                              <div className="flex items-center gap-3">
                                <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center', uploaded ? 'bg-green-100' : 'bg-amber-100')}>
                                  {uploaded ? (
                                    <CheckCircle className="h-5 w-5 text-green-600" />
                                  ) : (
                                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                                  )}
                                </div>
                                <div>
                                  <p className="font-medium">{docType}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {uploaded ? `Uploaded: ${uploaded.name}` : 'Required'}
                                  </p>
                                </div>
                              </div>
                              {!uploaded && (
                                <Label className="cursor-pointer">
                                  <input
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg"
                                    onChange={(e) => e.target.files && handleDocumentUpload(e.target.files)}
                                    className="sr-only"
                                    id={`doc-upload-${index}`}
                                  />
                                  <Button variant="outline" size="sm" type="button">
                                    <Upload className="h-4 w-4 mr-1" />
                                    Upload
                                  </Button>
                                </Label>
                              )}
                              {uploaded && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeDocument(uploaded.id)}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Additional optional documents */}
                      <div className="space-y-2">
                        <Label>Additional Documents (Optional)</Label>
                        <Label className="cursor-pointer">
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg"
                            multiple
                            onChange={(e) => e.target.files && handleDocumentUpload(e.target.files)}
                            className="sr-only"
                            id="additional-docs-upload"
                          />
                          <Button variant="outline" type="button">
                            <Upload className="h-4 w-4 mr-1" />
                            Add More Documents
                          </Button>
                        </Label>
                      </div>

                      {formData.documents.length > 0 && (
                        <div className="space-y-2 border-t pt-4">
                          <h4 className="font-medium">Uploaded Documents</h4>
                          <div className="space-y-2">
                            {formData.documents.map((doc) => (
                              <div key={doc.id} className="flex items-center justify-between p-2 bg-muted rounded">
                                <div className="flex items-center gap-3">
                                  <FileText className="h-5 w-5 text-muted-foreground" />
                                  <div>
                                    <p className="text-sm font-medium">{doc.name}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {(doc.size / 1024).toFixed(1)} KB
                                    </p>
                                  </div>
                                </div>
                                <Button variant="ghost" size="sm" onClick={() => removeDocument(doc.id)}>
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {errors.documents && <p className="text-sm text-destructive">{errors.documents}</p>}
                    </div>
                  )}

                  {step === 5 && (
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
                        <h3 className="font-semibold">Availability & Settings</h3>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Timezone</dt>
                            <dd className="font-medium">{formData.timezone}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Available Days</dt>
                            <dd className="font-medium">
                              {formData.availability.filter((a) => a.isAvailable).map((a) => DAYS_OF_WEEK[a.dayOfWeek]?.label).join(', ') || 'None'}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">Documents</dt>
                            <dd className="font-medium">{formData.documents.length} uploaded</dd>
                          </div>
                        </dl>
                      </div>
                      <div className="p-4 bg-muted rounded-lg">
                        <div className="space-y-3">
                          <Label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.acceptedTerms}
                              onChange={(e) => handleInputChange('acceptedTerms', e.target.checked)}
                              className="mt-1 h-4 w-4 rounded border-input text-primary focus:ring-primary"
                            />
                            <div>
                              <p className="font-medium">I agree to the <a href="#" className="underline">Terms of Service</a></p>
                              <p className="text-xs text-muted-foreground">Required to submit your application</p>
                            </div>
                          </Label>
                          <Label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.acceptedConsultantAgreement}
                              onChange={(e) => handleInputChange('acceptedConsultantAgreement', e.target.checked)}
                              className="mt-1 h-4 w-4 rounded border-input text-primary focus:ring-primary"
                            />
                            <div>
                              <p className="font-medium">I agree to the <a href="#" className="underline">Consultant Agreement</a></p>
                              <p className="text-xs text-muted-foreground">Required to submit your application</p>
                            </div>
                          </Label>
                        </div>
                        {errors.acceptedTerms && <p className="text-sm text-destructive">{errors.acceptedTerms}</p>}
                        {errors.acceptedConsultantAgreement && <p className="text-sm text-destructive">{errors.acceptedConsultantAgreement}</p>}
                      </div>
                      <div className="p-4 bg-muted rounded-lg">
                        <p className="text-sm text-muted-foreground">
                          By submitting this application, you confirm that all information provided is accurate and complete.
                          Your application will be reviewed within 2-5 business days.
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
                      {step < 5 && (
                        <Button type="button" onClick={handleNext}>
                          Next
                        </Button>
                      )}
                      {step === 5 && (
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