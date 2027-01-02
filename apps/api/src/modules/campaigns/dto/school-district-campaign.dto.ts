import { ApiProperty } from '@nestjs/swagger';
import {
  CampaignCategory,
  CampaignStatus,
  type PageResult,
  type SchoolDistrictCampaign,
} from '@nexoedu/shared';
import { CampaignStageDto } from './campaign-stages.dto';

/** Campaña distrital vista por el admin de un colegio. */
export class SchoolDistrictCampaignDto implements SchoolDistrictCampaign {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ enum: CampaignCategory })
  category!: CampaignCategory;

  @ApiProperty({ type: [CampaignStageDto] })
  stages!: CampaignStageDto[];

  @ApiProperty({ format: 'date-time' })
  startsAt!: string;

  @ApiProperty({ format: 'date-time' })
  endsAt!: string;

  @ApiProperty({ enum: [CampaignStatus.ACTIVE, CampaignStatus.CLOSED] })
  status!: CampaignStatus;

  @ApiProperty({ type: String, nullable: true })
  imageUrl!: string | null;

  @ApiProperty({ description: 'Estudiantes de la institución que cumplen los criterios.' })
  eligible!: number;

  @ApiProperty({ description: 'De esos, los que ya actualizaron sus datos.' })
  updated!: number;
}

/** Página de distritales que alcanzan al colegio. */
export class SchoolDistrictCampaignPageDto implements PageResult<SchoolDistrictCampaign> {
  @ApiProperty({ type: [SchoolDistrictCampaignDto] })
  items!: SchoolDistrictCampaignDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}
