import { Body, Controller, Get, MessageEvent, Param, Patch, Post, Sse } from '@nestjs/common';
import { filter, map, Observable } from 'rxjs';
import { DatasetEntryInput, SuiteContentUpdate, SuitesService } from '../suites/suites.service';
import { CreateExperimentDto, ExperimentsService } from './experiments.service';
import { ModelsService } from './models.service';

@Controller('api')
export class ExperimentsController {
  constructor(
    private readonly experiments: ExperimentsService,
    private readonly suites: SuitesService,
    private readonly models: ModelsService,
  ) {}

  @Get('models')
  listModels() {
    return this.models.list();
  }

  @Get('suites')
  listSuites() {
    return this.suites.list().map(({ dir, skillFiles, ...s }) => ({ ...s, skills: Object.keys(skillFiles) }));
  }

  @Get('suites/:id')
  getSuite(@Param('id') id: string) {
    const { dir, ...s } = this.suites.get(id);
    return s;
  }

  @Post('suites/:id/entries')
  addDatasetEntry(@Param('id') id: string, @Body() input: DatasetEntryInput) {
    const { suite: { dir, ...suite }, entry } = this.suites.addDatasetEntry(id, input);
    return { suite, entry };
  }

  @Patch('suites/:id/content')
  updateSuiteContent(@Param('id') id: string, @Body() edit: SuiteContentUpdate) {
    const { dir, ...suite } = this.suites.updateContent(id, edit);
    return suite;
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
