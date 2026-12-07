import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';

@Controller()
export class AppController {
  @Public()
  @Get()
  getRoot(): Record<string, string> {
    return {
      name: 'Consultancy Platform API',
      version: '1.0.0',
      status: 'running',
      documentation: '/api/docs',
    };
  }
}
