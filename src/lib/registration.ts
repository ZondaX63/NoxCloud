import { z } from "zod";
import { ALL_MODULES, LICENSED_APPS, APP_MODULES } from "@/lib/apps";
const text = (max: number) => z.string().trim().min(2, "Bu alan zorunlu").max(max);
export const registrationSchema = z.object({
  operation_key: z.string().uuid(), contact_name: text(120), email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().regex(/^[+\d\s()-]{10,25}$/, "Geçerli telefon girin"), company_name: text(200),
  tax_number: z.string().trim().regex(/^\d{10,11}$/, "VKN 10, TCKN 11 haneli olmalı"), tax_office: text(120),
  city: text(80), district: text(80), address: text(500), interested_apps: z.array(z.enum(["stock","sales","finance","people"])).max(4),
  note: z.string().trim().max(1000), consent: z.literal(true, { message: "Başvurunuz için veri işleme bilgilendirmesini kabul edin" }), website: z.string().max(200).default(""),
});
export type RegistrationInput = z.infer<typeof registrationSchema>;
export const licenseSchema = z.object({
  plan: text(80), apps: z.array(z.enum(["stock","sales","finance","people"])), modules: z.array(z.string()),
  max_products: z.number().int().min(1).max(10000000), max_users: z.number().int().min(1).max(100000),
  expires_at: z.string().datetime().nullable(),
}).superRefine((v,ctx) => {
  for (const m of v.modules) {
    const app = LICENSED_APPS.find(a => APP_MODULES[a].some(x => x.key === m));
    if (!ALL_MODULES.includes(m) || !app || !v.apps.includes(app)) ctx.addIssue({ code: "custom", message: "Modül için ilgili uygulama seçilmelidir", path: ["modules"] });
  }
  if (v.modules.includes("returns") && !v.modules.includes("documents")) ctx.addIssue({ code: "custom", message: "İade için faturalar modülü gerekli", path: ["modules"] });
  if (v.modules.includes("salaries") && !v.modules.includes("staff")) ctx.addIssue({ code: "custom", message: "Ödeme için personel kartları gerekli", path: ["modules"] });
});
export type LicenseInput = z.infer<typeof licenseSchema>;
export function licenseExpiry(date: string) { return date ? new Date(`${date}T23:59:59+03:00`).toISOString() : null; }
