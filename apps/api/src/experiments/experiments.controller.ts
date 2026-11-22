import { Body, Controller, Get, MessageEvent, Param, Post, Sse } from '@nestjs/common';
import { filter, map, Observable } from 'rxjs';
import { SuitesService } from '../suites/suites.service';
import { CreateExperimentDto, ExperimentsService } from './experiments.service';

@Controller('api')
export class ExperimentsController {
  constructor(
    private readonly experiments: ExperimentsService,
    private readonly suites: SuitesService,
  ) {}

  @Get('suites')
  listSuites() {
    return this.suites.list().map(({ dir, skillFiles, ...s }) => ({ ...s, skills: Object.keys(skillFiles) }));
  }

  @Get('suites/:id')
  getSuite(@Param('id') id: string) {
    const { dir, ...s } = this.suites.get(id);
    return s;
  }

  @Get('experiments')
  list() {
    return this.experiments.list();
  }

  @Post('experiments')
  create(@Body() dto: CreateExperimentDto) {
    return this.experiments.create(dto);
  }

  @Get('experiments/:id')
  results(@Param('id') id: string) {
    return this.experiments.results(id);
  }

  /** Live run updates for one experiment (server-sent events). */
  @Sse('experiments/:id/events')
  events(@Param('id') id: string): Observable<MessageEvent> {
    return this.experiments.events.pipe(
      filter((e) => e.experimentId === id),
      map((e) => ({ data: e.run })),
    );
  }

  @Get('runs/:id')
  run(@Param('id') id: string) {
    return this.experiments.run(id);
  }
}
