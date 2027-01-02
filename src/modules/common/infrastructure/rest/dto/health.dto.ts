import { Type } from 'typebox';

export const HealthReportDto = Type.Object({
  checks: Type.Array(
    Type.Object({
      name: Type.String(),
      status: Type.Enum(['ok', 'failed']),
    }),
  ),
});
