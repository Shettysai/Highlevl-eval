import { Body, Controller, Get, MessageEvent, Param, Patch, Post, Sse } from '@nestjs/common';
import { filter, map, Observable } from 'rxjs';
import { CreateTestCaseInput, DatasetContentUpdate, DatasetsService } from '../datasets/datasets.service';
import { CreateExperimentDto, ExperimentsService } from './experiments.service';
import { ModelsService } from './models.service';

@Controller('api')
export class ExperimentsController {
  constructor(
    private readonly experiments: ExperimentsService,
    private readonly datasets: DatasetsService,
    private readonly models: ModelsService,
  ) {}

  @Get('models')
  listModels() {
    return this.models.list();
  }

  @Get('datasets')
  listDatasets() {
    return this.datasets.list().map(({ dir, skillFiles, ...s }) => ({ ...s, skills: Object.keys(skillFiles) }));
  }

  @Get('datasets/:id')
  getDataset(@Param('id') id: string) {
    const { dir, ...s } = this.datasets.get(id);
    return s;
  }

  @Post('datasets/:id/test-cases')
  addTestCase(@Param('id') id: string, @Body() input: CreateTestCaseInput) {
    const { dataset: { dir, ...dataset }, entry } = this.datasets.addTestCase(id, input);
    return { dataset, entry };
  }

  @Patch('datasets/:id/content')
  updateDatasetContent(@Param('id') id: string, @Body() edit: DatasetContentUpdate) {
    const { dir, ...dataset } = this.datasets.updateContent(id, edit);
    return dataset;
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
