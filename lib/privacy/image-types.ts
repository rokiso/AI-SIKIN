import { z } from "zod";
export const privateImageUrlSchema = z
  .union([z.url(), z.string().regex(/^\/api\/v1\/privacy\/photos\/[a-f0-9-]+\/image$/)])
  .nullable();
