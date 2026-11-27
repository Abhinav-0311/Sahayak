import { z } from "zod";
import { fields } from "./schemes.ts";

export const profileSchema = z
  .object({
    state: z.string().trim().min(1).max(80).optional(),
    district: z.string().trim().min(1).max(100).optional(),
    age: z.number().int().min(0).max(120).optional(),
    bpl: z.boolean().optional(),
    farmer: z.boolean().optional(),
    ownsLand: z.boolean().optional(),
    landDateEligible: z.boolean().optional(),
    institutionalLand: z.boolean().optional(),
    governmentExcluded: z.boolean().optional(),
    pensionExcluded: z.boolean().optional(),
    taxPayer: z.boolean().optional(),
    publicOffice: z.boolean().optional(),
    professional: z.boolean().optional(),
  })
  .strict();

export const schemeIdSchema = z.enum(["pm-kisan", "pension"]);
export const intentSchema = z.enum([
  "discover",
  "confirm",
  "correct",
  "select",
  "next",
  "repeat",
  "explain",
  "unknown",
]);
export const fieldKeySchema = z.enum(
  Object.keys(fields) as [keyof typeof fields, ...(keyof typeof fields)[]],
);
const patchShape = Object.fromEntries(
  Object.entries(profileSchema.shape).map(([key, schema]) => [
    key,
    schema.nullable(),
  ]),
);
export const extractionSchema = z
  .object({
    transcript: z.string().max(4000),
    intent: intentSchema,
    patch: z.object(patchShape).strict(),
    scheme: schemeIdSchema.nullable(),
  })
  .strict();

export const sessionSchema = z
  .object({
    profile: profileSchema,
    selected: schemeIdSchema.nullable(),
    checklistIndex: z.number().int().min(0).max(3),
    questionKey: fieldKeySchema.nullable().default(null),
    confirmationPending: z.boolean().default(false),
    lastReply: z.string().max(3000).default(""),
  })
  .strict();

export const summarySchema = z
  .object({ profile: profileSchema, selected: schemeIdSchema })
  .strict();
export type Session = z.infer<typeof sessionSchema>;
