'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import { authApi } from '@/lib/api';
import type { TwoFactorSetupResponse } from '@/lib/api/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from '@/components/ui/use-toast';
import { Loader2, Shield, AlertCircle, CheckCircle, Copy, Eye, EyeOff } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

export default function TwoFactorSetupPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [showBackupCodes, setShowBackupCodes] = useState(false);
  const [code, setCode] = useState('');

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (user) {
      fetchSetup();
    }
  }, [user]);

  const fetchSetup = async () => {
    try {
      const data = await authApi.setupTwoFactor();
      setSetupData(data);
    } catch (error) {
      console.error('Failed to fetch 2FA setup:', error);
      toast({ title: 'Error', description: 'Failed to load 2FA setup', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!code || code.length !== 6) {
      toast({ title: 'Error', description: 'Enter a valid 6-digit code', variant: 'destructive' });
      return;
    }
    try {
      setVerifying(true);
      await authApi.verifyTwoFactor({ code });
      toast({ title: 'Success', description: 'Two-factor authentication enabled!' });
      router.push('/settings');
    } catch (error: unknown) {
      const err = error as { data?: { message?: string } };
      toast({ title: 'Error', description: err.data?.message || 'Invalid code', variant: 'destructive' });
    } finally {
      setVerifying(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied', description: 'Copied to clipboard' });
  };

  if (authLoading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!user) {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-4">
          <a href="/settings" className="flex items-center gap-2 text-sm text-muted-foreground hover:underline">
            <Shield className="h-4 w-4" />
            Back to Settings
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-md flex-1 px-4 py-8 w-full">
        <div className="w-full">
          <div className="mb-8 text-center">
            <div className="p-3 bg-primary/10 rounded-full w-fit mx-auto mb-4">
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-2xl font-bold">Two-Factor Authentication</h1>
            <p className="text-muted-foreground mt-2">
              Add an extra layer of security to your account
            </p>
          </div>

          {isLoading ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
              </CardContent>
            </Card>
          ) : setupData ? (
            <Card>
              <CardHeader>
                <CardTitle>Setup Authenticator App</CardTitle>
                <CardDescription>
                  Scan the QR code or enter the secret key in your authenticator app (Google Authenticator, Authy, etc.)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="text-center space-y-4">
                  {setupData.qrCode && (
                    <div>
                      <img
                        src={`data:image/png;base64,${setupData.qrCode}`}
                        alt="2FA QR Code"
                        className="mx-auto border rounded-lg p-4 bg-white dark:bg-black"
                        width={200}
                        height={200}
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Secret Key</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        value={showSecret ? setupData.secret : '••••••••••••••••'}
                        readOnly
                        className="flex-1 font-mono text-center text-lg"
                      />
                      <Button variant="outline" size="icon" onClick={() => setShowSecret(!showSecret)}>
                        {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => copyToClipboard(setupData.secret)}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">Keep this secret safe!</p>
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <Label htmlFor="code">Enter 6-digit Code</Label>
                  <Input
                    id="code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    maxLength={6}
                    className="text-center text-2xl tracking-widest font-mono"
                    autoComplete="one-time-code"
                  />
                </div>

                <Button className="w-full" onClick={handleVerify} disabled={verifying || code.length !== 6}>
                  {verifying ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Verify & Enable
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {backupCodes.length > 0 && (
            <Card className="mt-6 border-destructive">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertCircle className="h-5 w-5" />
                  Backup Codes
                </CardTitle>
                <CardDescription>
                  Save these codes in a safe place. Each code can be used once if you lose access to your authenticator app.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => setShowBackupCodes(!showBackupCodes)} className="w-full mb-4">
                  {showBackupCodes ? 'Hide' : 'Show'} Backup Codes
                </Button>
                {showBackupCodes && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {backupCodes.map((code, index) => (
                      <div key={index} className="flex items-center justify-between p-2 bg-muted rounded">
                        <code className="font-mono text-sm">{code}</code>
                        <Button variant="ghost" size="icon" onClick={() => copyToClipboard(code)}>
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <p className="text-center text-sm text-muted-foreground mt-6">
            <a href="/settings" className="underline">Back to Settings</a>
          </p>
        </div>
      </main>

      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Consultancy Platform
      </footer>
    </div>
  );
}