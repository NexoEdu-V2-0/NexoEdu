import { ApiPropertyOptional } from '@nestjs/swagger';
import { StudentStatus, type FreshnessLight, type ListStudentsQuery } from '@nexoedu/shared';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const FRESHNESS_VALUES: FreshnessLight[] = ['GREEN', 'YELLOW', 'RED'];

/**
 * Filtros de `GET /students` (HU-28). No declara `sort` a propósito: el orden es
 * fijo y `forbidNonWhitelisted` responde 400 si alguien lo manda.
 */
export class ListStudentsQueryDto implements ListStudentsQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página, desde 1.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Cantidad de elementos por página.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({ description: 'Parte de los nombres, apellidos o documento.' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Código del grado.', example: '9' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  grade?: string;

  @ApiPropertyOptional({
    enum: StudentStatus,
    enumName: 'StudentStatus',
    description: 'Sin este filtro se listan activos y egresados.',
  })
  @IsOptional()
  @IsIn(Object.values(StudentStatus))
  status?: StudentStatus;

  @ApiPropertyOptional({
    enum: FRESHNESS_VALUES,
    enumName: 'FreshnessLight',
    description: 'Semáforo de vigencia.',
  })
  @IsOptional()
  @IsIn(FRESHNESS_VALUES)
  freshness?: FreshnessLight;

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Con true, solo las cuentas sin activar; con false, las que ya no están pendientes.',
  })
  @IsOptional()
  // En la query todo llega como texto y `Boolean('false')` sería true, así que
  // convertimos a mano. Cualquier otro valor pasa igual y lo rechaza IsBoolean.
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  pendingActivation?: boolean;
}
