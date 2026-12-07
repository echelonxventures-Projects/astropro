import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MeetingProvider, CreateMeetingParams, MeetingResult, MeetingInfo } from './meeting.provider';
import { DailyProvider } from './daily.provider';

@Injectable()
export class MeetingService {
  private providers: Map<string, MeetingProvider> = new Map();
  private defaultProvider: string;

  constructor(
    private configService: ConfigService,
    private dailyProvider: DailyProvider,
  ) {
    // Register available providers
    this.providers.set('daily', this.dailyProvider);

    // Set default provider from config or fallback to 'daily'
    this.defaultProvider = this.configService.get<string>('MEETING_PROVIDER') || 'daily';
  }

  getProvider(name?: string): MeetingProvider {
    const providerName = name || this.defaultProvider;
    const provider = this.providers.get(providerName);

    if (!provider) {
      throw new BadRequestException(`Meeting provider '${providerName}' not found or not configured`);
    }

    return provider;
  }

  async createMeeting(params: CreateMeetingParams, providerName?: string): Promise<MeetingResult> {
    const provider = this.getProvider(providerName);
    return provider.createMeeting(params);
  }

  async endMeeting(meetingId: string, providerName?: string): Promise<void> {
    const provider = this.getProvider(providerName);
    return provider.endMeeting(meetingId);
  }

  async getMeetingInfo(meetingId: string, providerName?: string): Promise<MeetingInfo | null> {
    const provider = this.getProvider(providerName);
    return provider.getMeetingInfo(meetingId);
  }

  getAvailableProviders(): string[] {
    return Array.from(this.providers.keys());
  }
}