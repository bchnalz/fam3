import { z } from "zod";

const year = z.coerce
  .number()
  .int()
  .min(1000, "Tahun terlalu kecil")
  .refine((y) => y <= new Date().getFullYear(), "Tahun belum terjadi");
const optionalText = z.string().trim().max(120, "Terlalu panjang").optional().or(z.literal("").transform(() => undefined));

export const personInput = z
  .object({
    title: optionalText,
    givenName: z.string().trim().min(1, "Nama belum diisi. Tulis nama yang biasa dipakai keluarga.").max(80),
    surname: optionalText,
    sex: z.enum(["L", "P", "U"]),
    birthYear: year.optional().nullable(),
    birthQualifier: z.enum(["exact", "year", "about", "before", "after", "unknown"]).default("year"),
    birthPlace: optionalText,
    isDeceased: z.coerce.boolean().default(false),
    deathYear: year.optional().nullable(),
    burialPlace: optionalText,
    domicile: optionalText,
  })
  .refine((p) => !(p.birthYear && p.deathYear && p.deathYear < p.birthYear), {
    message: "Tahun wafat tidak boleh sebelum tahun lahir.",
    path: ["deathYear"],
  });

export type PersonInput = z.infer<typeof personInput>;

export const relation = z.enum(["child", "parent", "sibling", "spouse"]);
export type Relation = z.infer<typeof relation>;

export const uuid = z.string().uuid();
