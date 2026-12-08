import z from "zod";

/** Trimmed and lowercase. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const idParamSchema = z.object({ id: z.uuid() });

export const ADMIN_PAGE_DEFAULT_LIMIT = 50;
export const ADMIN_PAGE_MAX_LIMIT = 100;

/** `limit` and `offset` query of the admin list pages. */
export const adminPageQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_PAGE_MAX_LIMIT)
    .default(ADMIN_PAGE_DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).default(0),
});
