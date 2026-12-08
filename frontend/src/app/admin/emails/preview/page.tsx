'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { adminApi } from '@/lib/api';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Loader2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  RefreshCw,
  Mail,
  FileText,
  Search,
  Copy,
  Check,
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/components/ui/use-toast';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface EmailTemplate {
  templateName: string;
  html: string;
  sampleData: Record<string, unknown>;
  error?: string;
}

interface TemplateListItem {
  templateName: string;
}

export default function EmailTemplatePreviewPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showSourceDialog, setShowSourceDialog] = useState(false);
  const [showDataDialog, setShowDataDialog] = useState(false);
  const [currentTemplate, setCurrentTemplate] = useState<EmailTemplate | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'SUPER_ADMIN')) {
      router.push('/user');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      fetchTemplates();
    }
  }, [user]);

  const fetchTemplates = async () => {
    setIsLoading(true);
    try {
      // Fetch all templates in one request (returns combined HTML)
      const response = await fetch('/api/admin/emails/preview?format=json', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        },
      });
      if (!response.ok) throw new Error('Failed to fetch templates');
      const data = await response.json();
      setTemplates(data.templates || []);
    } catch (error) {
      console.error('Failed to fetch templates:', error);
      toast({ title: 'Error', description: 'Failed to load email templates', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const filteredTemplates = templates.filter(t =>
    t.templateName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const openSourceDialog = (template: EmailTemplate) => {
    setCurrentTemplate(template);
    setShowSourceDialog(true);
  };

  const openDataDialog = (template: EmailTemplate) => {
    setCurrentTemplate(template);
    setShowDataDialog(true);
  };

  const copyHtml = async (html: string) => {
    try {
      await navigator.clipboard.writeText(html);
      toast({ title: 'Copied', description: 'HTML copied to clipboard' });
    } catch {
      toast({ title: 'Error', description: 'Failed to copy', variant: 'destructive' });
    }
  };

  const downloadHtml = (templateName: string, html: string) => {
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: 'Downloaded', description: `${templateName}.html downloaded` });
  };

  const openInNewTab = (html: string) => {
    const newWindow = window.open('', '_blank');
    if (newWindow) {
      newWindow.document.write(html);
      newWindow.document.close();
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user || user.role !== 'SUPER_ADMIN') {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-4">
            <span className="text-lg font-semibold">Email Template Preview</span>
            <Badge variant="outline" className="text-xs">SUPER_ADMIN</Badge>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <a href="/admin" className="hover:underline">Admin Dashboard</a>
            <a href="/user" className="hover:underline">User Dashboard</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl flex-1 px-4 py-8 w-full">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold">Email Templates</h1>
                <p className="text-muted-foreground">
                  Preview and test all email templates with sample data. Use for Litmus, Email on Acid, or browser testing.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={fetchTemplates}>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </Button>
              </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-input bg-background rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Template List Sidebar + Preview */}
            <div className="grid lg:grid-cols-[280px_1fr] gap-6">
              {/* Template List Sidebar */}
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Templates ({filteredTemplates.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="max-h-[calc(100vh-300px)] overflow-y-auto">
                      {filteredTemplates.length === 0 ? (
                        <div className="p-6 text-center text-muted-foreground">
                          No templates found
                        </div>
                      ) : (
                        <ul className="divide-y divide-border">
                          {filteredTemplates.map((template, index) => (
                            <li key={template.templateName}>
                              <button
                                onClick={() => setActiveIndex(templates.indexOf(template))}
                                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors ${
                                  templates.indexOf(template) === activeIndex
                                    ? 'bg-primary text-primary-foreground'
                                    : 'hover:bg-accent'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <Mail className="h-4 w-4" />
                                  <span className="font-medium truncate">{template.templateName}</span>
                                </div>
                                {template.error && (
                                  <Badge variant="destructive" className="text-xs">Error</Badge>
                                )}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Template Preview */}
              <div className="space-y-4">
                {templates.length === 0 ? (
                  <Card className="py-12 text-center">
                    <CardContent>
                      <Mail className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                      <h3 className="text-lg font-semibold mb-2">No templates available</h3>
                      <p className="text-muted-foreground">Check backend configuration</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <Mail className="h-5 w-5 text-primary" />
                            <div>
                              <CardTitle className="text-lg">{templates[activeIndex]?.templateName || 'Select a template'}</CardTitle>
                              <p className="text-sm text-muted-foreground">
                                {templates[activeIndex]?.error ? 'Error rendering template' : 'Preview with sample data'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={() => openDataDialog(templates[activeIndex]!)} disabled={!templates[activeIndex]}>
                              <FileText className="h-4 w-4 mr-2" />
                              Sample Data
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => openSourceDialog(templates[activeIndex]!)} disabled={!templates[activeIndex]}>
                              <FileText className="h-4 w-4 mr-2" />
                              HTML Source
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => copyHtml(templates[activeIndex]?.html || '')} disabled={!templates[activeIndex]}>
                              <Copy className="h-4 w-4 mr-2" />
                              Copy HTML
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => downloadHtml(templates[activeIndex]?.templateName || 'template', templates[activeIndex]?.html || '')} disabled={!templates[activeIndex]}>
                              <Download className="h-4 w-4 mr-2" />
                              Download
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => openInNewTab(templates[activeIndex]?.html || '')} disabled={!templates[activeIndex]}>
                              <ExternalLink className="h-4 w-4 mr-2" />
                              Open in Tab
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-0">
                        <div className="border-t border-border">
                          <div className="aspect-video min-h-[500px] w-full">
                            {templates[activeIndex]?.error ? (
                              <div className="flex h-full items-center justify-center p-4 text-destructive">
                                <div className="text-center">
                                  <p className="font-medium">Error rendering template</p>
                                  <p className="text-sm text-muted-foreground mt-1">{templates[activeIndex]?.error}</p>
                                </div>
                              </div>
                            ) : (
                              <iframe
                                srcDoc={templates[activeIndex]?.html || ''}
                                className="w-full h-full border-0"
                                title={`Preview of ${templates[activeIndex]?.templateName}`}
                                sandbox="allow-scripts allow-same-origin allow-forms"
                              />
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Navigation */}
                    {templates.length > 1 && (
                      <div className="flex items-center justify-between">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveIndex(i => Math.max(0, i - 1))}
                          disabled={activeIndex === 0}
                        >
                          <ChevronLeft className="h-4 w-4 mr-2" />
                          Previous
                        </Button>
                        <span className="text-sm text-muted-foreground">
                          Template {activeIndex + 1} of {templates.length}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveIndex(i => Math.min(templates.length - 1, i + 1))}
                          disabled={activeIndex === templates.length - 1}
                        >
                          Next
                          <ChevronRight className="h-4 w-4 ml-2" />
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* HTML Source Dialog */}
      {showSourceDialog && currentTemplate && (
        <Dialog open={showSourceDialog} onOpenChange={setShowSourceDialog}>
          <DialogContent className="max-w-4xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle>HTML Source: {currentTemplate.templateName}</DialogTitle>
              <DialogDescription>Copy or inspect the raw HTML output</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="htmlSource">Source</Label>
                <Button variant="outline" size="sm" onClick={() => copyHtml(currentTemplate.html)}>
                  <Copy className="h-4 w-4 mr-2" />
                  Copy
                </Button>
              </div>
              <Textarea
                id="htmlSource"
                value={currentTemplate.html}
                readOnly
                rows={25}
                className="font-mono text-sm"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowSourceDialog(false)}>Close</Button>
              <Button onClick={() => copyHtml(currentTemplate.html)}>
                <Copy className="h-4 w-4 mr-2" />
                Copy to Clipboard
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Sample Data Dialog */}
      {showDataDialog && currentTemplate && (
        <Dialog open={showDataDialog} onOpenChange={setShowDataDialog}>
          <DialogContent className="max-w-2xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle>Sample Data: {currentTemplate.templateName}</DialogTitle>
              <DialogDescription>JSON data used to render this template preview</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <Textarea
                value={JSON.stringify(currentTemplate.sampleData, null, 2)}
                readOnly
                rows={25}
                className="font-mono text-sm"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowDataDialog(false)}>Close</Button>
              <Button onClick={() => navigator.clipboard.writeText(JSON.stringify(currentTemplate.sampleData, null, 2))}>
                <Copy className="h-4 w-4 mr-2" />
                Copy JSON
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