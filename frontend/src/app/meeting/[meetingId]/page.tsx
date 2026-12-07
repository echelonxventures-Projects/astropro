'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/providers/auth-provider';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Loader2,
  Video,
  Mic,
  MicOff,
  Camera,
  CameraOff,
  Users,
  Settings,
  X,
  CheckCircle,
  AlertCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface MeetingInfo {
  meetingId: string;
  meetingUrl: string;
  hostUrl?: string;
  consultantName?: string;
  userName?: string;
  scheduledAt?: string;
  durationMinutes?: number;
  status?: 'scheduled' | 'active' | 'ended';
}

function MeetingRoomContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [meetingInfo, setMeetingInfo] = useState<MeetingInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [mediaState, setMediaState] = useState({
    audioEnabled: true,
    videoEnabled: true,
  });
  const [connectionQuality, setConnectionQuality] = useState<'good' | 'poor' | 'disconnected'>('good');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const meetingId = params.meetingId as string;
  const isHost = searchParams.get('host') === 'true';
  const token = searchParams.get('t');

  useEffect(() => {
    if (!meetingId) return;

    const fetchMeetingInfo = async () => {
      try {
        setIsLoading(true);
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
        const response = await fetch(`${API_URL}/appointments/meeting/${meetingId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to fetch meeting info');
        }

        const data = await response.json();
        setMeetingInfo(data.data);
      } catch (err) {
        console.error('Failed to fetch meeting info:', err);
        setError('Failed to load meeting. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchMeetingInfo();
  }, [meetingId]);

  useEffect(() => {
    // Listen for Daily.co iframe events
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://your-domain.daily.co' && !event.origin.includes('daily.co')) {
        // In development, allow localhost
        if (!event.origin.includes('localhost') && !event.origin.includes('127.0.0.1')) {
          return;
        }
      }

      if (event.data?.type === 'daily-event') {
        switch (event.data.event) {
          case 'joined-meeting':
            setConnectionQuality('good');
            break;
          case 'left-meeting':
            setConnectionQuality('disconnected');
            break;
          case 'network-quality-changed':
            setConnectionQuality(event.data.quality === 'high' ? 'good' : 'poor');
            break;
          case 'camera-error':
          case 'microphone-error':
            console.warn('Media error:', event.data.error);
            break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const sendIframeMessage = (message: any) => {
    if (iframeRef.current && iframeRef.current.contentWindow) {
      iframeRef.current.contentWindow.postMessage(message, '*');
    }
  };

  const toggleAudio = () => {
    const newState = !mediaState.audioEnabled;
    setMediaState(prev => ({ ...prev, audioEnabled: newState }));
    sendIframeMessage({ type: 'daily-action', action: 'toggle-microphone' });
  };

  const toggleVideo = () => {
    const newState = !mediaState.videoEnabled;
    setMediaState(prev => ({ ...prev, videoEnabled: newState }));
    sendIframeMessage({ type: 'daily-action', action: 'toggle-camera' });
  };

  const leaveMeeting = () => {
    sendIframeMessage({ type: 'daily-action', action: 'leave' });
    router.push(isHost ? '/consultant/dashboard' : '/appointments');
  };

  const getMeetingUrl = () => {
    if (meetingInfo) {
      return isHost && meetingInfo.hostUrl ? meetingInfo.hostUrl : meetingInfo.meetingUrl;
    }
    // Fallback: construct from meetingId and token
    const baseUrl = `https://your-domain.daily.co/${meetingId}`;
    return token ? `${baseUrl}?t=${token}` : baseUrl;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center py-12 gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <p className="text-muted-foreground">Loading meeting...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="w-full max-w-md border-destructive">
          <CardContent className="flex flex-col items-center py-12 gap-4 text-center">
            <AlertCircle className="h-12 w-12 text-destructive" />
            <h2 className="text-xl font-semibold">Unable to Load Meeting</h2>
            <p className="text-muted-foreground">{error}</p>
            <Button variant="outline" onClick={() => router.back()}>
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const meetingUrl = getMeetingUrl();

  return (
    <div className="h-screen flex flex-col bg-black">
      {/* Top Bar */}
      <header className="flex items-center justify-between p-4 bg-black/80 backdrop-blur border-b border-white/10 z-10">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={leaveMeeting}
            className="text-white hover:bg-white/10"
            aria-label="Leave meeting"
          >
            <X className="h-6 w-6" />
          </Button>
          <div>
            <h1 className="text-lg font-semibold text-white">
              {meetingInfo?.consultantName
                ? isHost
                  ? `Meeting with ${meetingInfo.userName}`
                  : `Meeting with ${meetingInfo.consultantName}`
                : 'Consultation Meeting'}
            </h1>
            <p className="text-sm text-white/70">
              {meetingInfo?.scheduledAt
                ? `Scheduled: ${new Date(meetingInfo.scheduledAt).toLocaleString()}`
                : 'Live now'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Connection Quality Indicator */}
          <div className="flex items-center gap-1">
            {connectionQuality === 'good' && <Wifi className="h-4 w-4 text-green-400" />}
            {connectionQuality === 'poor' && <Wifi className="h-4 w-4 text-yellow-400" />}
            {connectionQuality === 'disconnected' && <WifiOff className="h-4 w-4 text-red-400" />}
            <span className="text-xs text-white/70 capitalize hidden sm:block">
              {connectionQuality}
            </span>
          </div>

          {/* Media Controls */}
          <Button
            variant={mediaState.audioEnabled ? 'secondary' : 'destructive'}
            size="icon"
            onClick={toggleAudio}
            className="h-10 w-10"
            aria-label={mediaState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {mediaState.audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </Button>
          <Button
            variant={mediaState.videoEnabled ? 'secondary' : 'destructive'}
            size="icon"
            onClick={toggleVideo}
            className="h-10 w-10"
            aria-label={mediaState.videoEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {mediaState.videoEnabled ? <Camera className="h-5 w-5" /> : <CameraOff className="h-5 w-5" />}
          </Button>

          {/* Leave Button */}
          <Button
            variant="destructive"
            size="icon"
            onClick={leaveMeeting}
            className="h-10 w-10 ml-2"
            aria-label="Leave meeting"
          >
            <Video className="h-5 w-5" />
          </Button>
        </div>
      </header>

      {/* Meeting Iframe */}
      <main className="flex-1 relative overflow-hidden">
        <iframe
          ref={(el) => { iframeRef.current = el; }}
          src={meetingUrl}
          title="Video Meeting"
          allow="camera; microphone; fullscreen; display-capture"
          className={cn(
            'w-full h-full border-0',
            iframeLoaded ? 'opacity-100' : 'opacity-0'
          )}
          onLoad={() => setIframeLoaded(true)}
          style={{
            transform: 'scale(1)',
            transformOrigin: 'center center',
          }}
        />

        {!iframeLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-black z-10">
            <div className="flex flex-col items-center gap-4 text-white">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
              <p>Joining meeting...</p>
              <p className="text-sm text-white/50">Please allow camera and microphone access</p>
            </div>
          </div>
        )}

        {/* Permission fallback */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
          <p className="text-xs text-white/50 px-3 py-1 bg-black/50 rounded backdrop-blur">
            Having issues? Make sure you've granted camera and microphone permissions.
          </p>
        </div>
      </main>

      {/* Bottom Info Bar (mobile) */}
      <footer className="lg:hidden p-4 bg-black/80 backdrop-blur border-t border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={toggleAudio} className="text-white">
              {mediaState.audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleVideo} className="text-white">
              {mediaState.videoEnabled ? <Camera className="h-5 w-5" /> : <CameraOff className="h-5 w-5" />}
            </Button>
          </div>
          <div className="flex items-center gap-1 text-xs text-white/70">
            {connectionQuality === 'good' && <Wifi className="h-3 w-3 text-green-400" />}
            {connectionQuality === 'poor' && <Wifi className="h-3 w-3 text-yellow-400" />}
            {connectionQuality === 'disconnected' && <WifiOff className="h-3 w-3 text-red-400" />}
            <span className="capitalize">{connectionQuality}</span>
          </div>
          <Button variant="destructive" size="icon" onClick={leaveMeeting} className="text-white">
            <Video className="h-5 w-5" />
          </Button>
        </div>
      </footer>
    </div>
  );
}

export default function MeetingPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    }>
      <MeetingRoomContent />
    </Suspense>
  );
}