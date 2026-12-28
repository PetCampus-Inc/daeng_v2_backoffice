import { z } from 'zod';

const keyword = z
  .string()
  .trim()
  .max(100)
  .transform((value) => (value === '' ? undefined : value))
  .optional();
const page = {
  keyword,
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
};

export const overviewQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) });
export const membersQuerySchema = z.object({ ...page, type: z.enum(['GUARDIAN', 'OWNER', 'WITHDRAWN']).optional() });
export const schoolsQuerySchema = z.object({ ...page, status: z.enum(['ACTIVE', 'CLOSED']).optional() });
export const verificationsQuerySchema = z.object({
  ...page,
  status: z.enum(['KINDERGARTEN_INFO_COMPLETED', 'BUSINESS_REGISTRATION_PENDING', 'SUBMITTED', 'REVOKED']).optional(),
});

export type OverviewQuery = z.infer<typeof overviewQuerySchema>;
export type MembersQuery = z.infer<typeof membersQuerySchema>;
export type SchoolsQuery = z.infer<typeof schoolsQuerySchema>;
export type VerificationsQuery = z.infer<typeof verificationsQuerySchema>;

export const kindergartenImportSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  duplicatePolicy: z.enum(['SKIP', 'OVERWRITE']),
  items: z
    .array(
      z.object({
        data: z.record(z.string(), z.unknown()),
        warningCodes: z.array(
          z.enum([
            'MISSING_PLACE_ID',
            'MISSING_NAME',
            'NAME_NO_KEYWORD',
            'MISSING_PHONE',
            'MISSING_ADDRESS',
            'MISSING_COORDINATES',
            'COORDINATES_OUT_OF_KOREA',
            'NO_PHOTOS',
            'NO_BUSINESS_HOURS',
            'NO_PRICE',
            'DUPLICATE_IN_FILE',
            'DUPLICATE_EXISTING',
          ])
        ),
      })
    )
    .min(1)
    .max(5000),
});

export type KindergartenImportBody = z.infer<typeof kindergartenImportSchema>;
