'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import { documentsApi } from '@/lib/api';
import type { Document, PaginatedResponse, DocumentUploadResponse } from '@/lib/api/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Loader2,
  FileText,
  Download,
  Share2,
  Trash2,
  Upload,
  Search,
  ChevronLeft,
  ChevronRight,
  Eye,
  AlertCircle,
  CheckCircle,
  X,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from '@/components/ui/toast';
import { useToast } from '@/components/ui/use-toast';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils/cn';

export default function DocumentsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadAppointmentId, setUploadAppointmentId] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [shareUserId, setShareUserId] = useState('');
  const [shareAccessLevel, setShareAccessLevel] = useState<'VIEW' | 'DOWNLOAD'>('VIEW');
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [useDirectUpload, setUseDirectUpload] = useState(true); // Toggle between direct S3 and regular upload

  useEffect(() => {
    if (!authLoading && !user) {
      // Middleware will redirect
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (user) {
      fetchDocuments();
    }
  }, [user, page]);

  const fetchDocuments = async () => {
    try {
      setIsLoading(true);
      const data = await documentsApi.list({ page, limit });
      setDocuments(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
      toast({ title: 'Error', description: 'Failed to load documents', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 10 * 1024 * 1024) {
        toast({ title: 'Error', description: 'File size must be less than 10MB', variant: 'destructive' });
        return;
      }
      setSelectedFile(file);
      setUploadName(file.name);
    }
  };

  // Calculate SHA-256 checksum of a file
  const calculateChecksum = useCallback(async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }, []);

  // Upload directly to S3 using presigned URL with progress tracking
  const uploadToS3 = useCallback(async (
    url: string,
    fields: Record<string, string>,
    file: File,
    onProgress: (progress: number) => void
  ): Promise<void> => {
    const formData = new FormData();
    // Append all presigned fields first
    Object.entries(fields).forEach(([key, value]) => {
      formData.append(key, value);
    });
    // Append file last (required by S3)
    formData.append('file', file);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          onProgress(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      });

      xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
      xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));

      xhr.open('POST', url);
      xhr.send(formData);
    });
  }, []);

  const handleUpload = async () => {
    if (!selectedFile) return;
    try {
      setUploading(true);
      setUploadProgress(0);

      if (useDirectUpload) {
        // Direct-to-S3 upload flow
        const presigned = await documentsApi.getPresignedUploadUrl({
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          maxSize: selectedFile.size,
          appointmentId: uploadAppointmentId || undefined,
        });

        // Upload to S3 with progress
        await uploadToS3(presigned.url, presigned.fields, selectedFile, setUploadProgress);

        // Calculate checksum
        const checksum = await calculateChecksum(selectedFile);

        // Confirm upload completion
        await documentsApi.confirmUpload(presigned.documentId, {
          size: selectedFile.size,
          checksum,
        });

        toast({ title: 'Success', description: 'Document uploaded successfully' });
      } else {
        // Regular upload flow (through backend)
        await documentsApi.upload(selectedFile, {
          name: uploadName || undefined,
          appointmentId: uploadAppointmentId || undefined,
        });
        toast({ title: 'Success', description: 'Document uploaded successfully' });
      }

      setShowUploadDialog(false);
      setSelectedFile(null);
      setUploadName('');
      setUploadAppointmentId('');
      setUploadProgress(0);
      fetchDocuments();
    } catch (error: unknown) {
      const err = error as { data?: { message?: string }; message?: string };
      toast({ title: 'Error', description: err.data?.message || err.message || 'Failed to upload document', variant: 'destructive' });
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDownload = async (doc: Document) => {
    try {
      const blob = await documentsApi.download(doc.id);
      const url = window.URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = doc.name;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to download document', variant: 'destructive' });
    }
  };

  const handleDelete = async (documentId: string) => {
    if (!confirm('Delete this document?')) return;
    try {
      setDeletingId(documentId);
      await documentsApi.delete(documentId);
      toast({ title: 'Success', description: 'Document deleted' });
      fetchDocuments();
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to delete document', variant: 'destructive' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleShare = async () => {
    if (!sharingId || !shareUserId.trim()) return;
    try {
      await documentsApi.share(sharingId, shareUserId, shareAccessLevel);
      toast({ title: 'Success', description: 'Document shared successfully' });
      setShowShareDialog(false);
      setSharingId(null);
      setShareUserId('');
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Failed to share document', variant: 'destructive' });
    }
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType.startsWith('video/')) return '🎥';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType === 'application/pdf') return '📄';
    if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
    if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return '📊';
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return '📋';
    if (mimeType.includes('zip') || mimeType.includes('compressed')) return '📦';
    return '📄';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!user) {
    return null;
  }

  return (
    <ToastProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <header className="border-b">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <a href="/user" className="flex items-center gap-2 text-sm text-muted-foreground hover:underline">
              <FileText className="h-4 w-4" />
              Back to Dashboard
            </a>
          </div>
        </header>

        <main className="mx-auto max-w-6xl flex-1 px-4 py-8 w-full">
          <div className="w-full">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-3xl font-bold">Documents</h1>
                <p className="text-muted-foreground mt-2">Manage your uploaded documents</p>
              </div>
              <Button onClick={() => setShowUploadDialog(true)}>
                <Upload className="h-4 w-4 mr-2" />
                Upload Document
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-muted rounded-lg" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 bg-muted rounded w-1/4" />
                          <div className="h-3 bg-muted rounded w-1/2" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : documents.length === 0 ? (
              <Card className="py-12 text-center">
                <CardContent>
                  <FileText className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No documents yet</h3>
                  <p className="text-muted-foreground mb-4">Upload your first document to get started</p>
                  <Button onClick={() => setShowUploadDialog(true)}>
                    <Upload className="h-4 w-4 mr-2" />
                    Upload Document
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="space-y-4">
                  {documents.map((document) => (
                    <Card key={document.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <div className="text-3xl">{getFileIcon(document.mimeType)}</div>
                            <div className="min-w-0">
                              <h3 className="font-semibold truncate">{document.name}</h3>
                              <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
                                <span>{document.mimeType}</span>
                                <span>{formatFileSize(document.sizeBytes)}</span>
                                <span>{formatDistanceToNow(new Date(document.createdAt), { addSuffix: true })}</span>
                                {document.appointmentId && (
                                  <Badge variant="secondary">Appointment</Badge>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" size="icon" onClick={() => handleDownload(document)}>
                              <Download className="h-4 w-4" />
                            </Button>
                            <Button variant="outline" size="icon" onClick={() => { setSharingId(document.id); setShowShareDialog(true); }}>
                              <Share2 className="h-4 w-4" />
                            </Button>
                            <Button variant="outline" size="icon" onClick={() => handleDelete(document.id)} disabled={deletingId === document.id}>
                              {deletingId === document.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 mt-6">
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="px-4 text-sm">Page {page} of {totalPages} ({total} documents)</span>
                    <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </main>

        {showUploadDialog && (
          <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Upload Document</DialogTitle>
                <DialogDescription>Maximum file size: 10MB</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>File</Label>
                  <div className="border-2 border-dashed border-muted rounded-lg p-6 text-center">
                    <input
                      type="file"
                      onChange={handleFileSelect}
                      className="hidden"
                      id="fileUpload"
                      accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.zip"
                    />
                    <label htmlFor="fileUpload" className="cursor-pointer">
                      <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-sm text-muted-foreground">Click to upload or drag and drop</p>
                      <p className="text-xs text-muted-foreground">PDF, DOC, TXT, JPG, PNG, ZIP (max 10MB)</p>
                    </label>
                    {selectedFile && (
                      <div className="mt-3 p-3 bg-muted rounded-lg text-left">
                        <p className="font-medium text-sm">{selectedFile.name}</p>
                        <p className="text-xs text-muted-foreground">{formatFileSize(selectedFile.size)}</p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="uploadName">Document Name (optional)</Label>
                  <Input id="uploadName" value={uploadName} onChange={e => setUploadName(e.target.value)} placeholder="Auto-filled from filename" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="uploadAppointmentId">Appointment ID (optional)</Label>
                  <Input id="uploadAppointmentId" value={uploadAppointmentId} onChange={e => setUploadAppointmentId(e.target.value)} placeholder="Link to an appointment" />
                </div>

                {/* Upload Method Toggle */}
                <div className="space-y-2 pt-2 border-t">
                  <Label>Upload Method</Label>
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="uploadMethod"
                        checked={useDirectUpload}
                        onChange={() => setUseDirectUpload(true)}
                        className="h-4 w-4"
                      />
                      <span className="text-sm">Direct to S3 (faster, with progress)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="uploadMethod"
                        checked={!useDirectUpload}
                        onChange={() => setUseDirectUpload(false)}
                        className="h-4 w-4"
                      />
                      <span className="text-sm">Via Backend (fallback)</span>
                    </label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Direct upload requires S3 configuration. Fallback uses backend if S3 is not configured.
                  </p>
                </div>

                {/* Upload Progress */}
                {uploading && (
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex items-center justify-between text-sm">
                      <span>Uploading{useDirectUpload ? ' to S3' : ''}...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    {uploadProgress === 100 && (
                      <p className="text-xs text-green-600 dark:text-green-400">Upload complete, verifying...</p>
                    )}
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowUploadDialog(false)} disabled={uploading}>Cancel</Button>
                <Button onClick={handleUpload} disabled={uploading || !selectedFile}>
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      {uploadProgress > 0 ? `Uploading... ${uploadProgress}%` : 'Preparing...'}
                    </>
                  ) : 'Upload'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}

        {showShareDialog && (
          <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Share Document</DialogTitle>
                <DialogDescription>Enter the user ID to share with</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="shareUserId">User ID</Label>
                  <Input id="shareUserId" value={shareUserId} onChange={e => setShareUserId(e.target.value)} placeholder="Enter user ID" />
                </div>
                <div className="space-y-2">
                  <Label>Access Level</Label>
                  <Select value={shareAccessLevel} onValueChange={(value) => setShareAccessLevel(value as 'VIEW' | 'DOWNLOAD')}>
                    <SelectTrigger><SelectValue placeholder="Select access level" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="VIEW">View Only</SelectItem>
                      <SelectItem value="DOWNLOAD">View & Download</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => { setShowShareDialog(false); setSharingId(null); setShareUserId(''); }}>Cancel</Button>
                <Button onClick={handleShare} disabled={!shareUserId.trim()}>Share</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}

        <ToastViewport />
      </div>
    </ToastProvider>
  );
}