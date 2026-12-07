import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '@prisma/client';
import { ElasticsearchService } from './elasticsearch.service';
import { SearchConsultantsDto } from './dto/search.dto';

@ApiTags('search')
@Controller('search')
@UseGuards(RolesGuard)
export class ElasticsearchController {
  constructor(private readonly searchService: ElasticsearchService) {}

  @Get('status')
  @Public()
  @ApiOperation({ summary: 'Whether the search engine is configured' })
  status() {
    return { engine: this.searchService.enabled ? 'elasticsearch' : 'postgres' };
  }

  @Post('consultants')
  @Public()
  @ApiOperation({ summary: 'Search consultants (Elasticsearch with Postgres fallback)' })
  searchConsultants(@Body() dto: SearchConsultantsDto) {
    return this.searchService.searchConsultants(dto);
  }

  @Post('index/consultants')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reindex consultants into the search engine (admin)' })
  reindex() {
    return this.searchService.indexConsultants();
  }
}