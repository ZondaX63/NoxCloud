import { describe,expect,it } from "vitest";
import { registrationSchema,licenseSchema,licenseExpiry } from "@/lib/registration";
import { appLicensed,pageLicensed,ALL_MODULES,LICENSED_APPS } from "@/lib/apps";
const application={operation_key:'11111111-1111-4111-8111-111111111111',contact_name:'Test Yetkili',email:'TEST@example.com',phone:'05321234567',company_name:'Test Şirket',tax_number:'1234567890',tax_office:'Test Vergi Dairesi',city:'İstanbul',district:'Kadıköy',address:'Test Sokak No 1',interested_apps:['stock'],note:'',consent:true,website:''};
const license={plan:'Özel',apps:LICENSED_APPS,modules:ALL_MODULES,max_products:500,max_users:3,expires_at:null};
describe('Kontrollü şirket başvuruları',()=>{
 it('şirket adı, vergi ve adres bilgileri zorunludur',()=>{for(const field of ['company_name','tax_number','tax_office','city','district','address']) expect(registrationSchema.safeParse({...application,[field]:''}).success).toBe(false);});
 it('e-posta normalize edilir',()=>{expect(registrationSchema.parse(application).email).toBe('test@example.com');});
 it('başvuru için veri işleme bilgilendirmesi gereklidir',()=>{expect(registrationSchema.safeParse({...application,consent:false}).success).toBe(false);});
 it('personel ayrı lisanslanır',()=>{expect(appLicensed('people',['stock','sales','finance'])).toBe(false);expect(appLicensed('people',['people'])).toBe(true);});
 it('uygulama olmadan modül açılamaz',()=>{expect(licenseSchema.safeParse({...license,apps:['stock'],modules:['salaries']}).success).toBe(false);});
 it('modül kapalıyken doğrudan sayfaya erişim de kapalıdır',()=>{expect(pageLicensed('/depolar',['stock'],['counts'])).toBe(false);expect(pageLicensed('/depolar',['stock'],['multi_warehouse'])).toBe(true);});
 it('iade, fatura modülüne bağlıdır',()=>{expect(licenseSchema.safeParse({...license,modules:['returns']}).success).toBe(false);});
 it('personel ödemeleri personel kartlarına bağlıdır',()=>{expect(licenseSchema.safeParse({...license,modules:['salaries']}).success).toBe(false);});
 it('ürün ve kullanıcı kotaları en az birdir',()=>{expect(licenseSchema.safeParse({...license,max_products:0}).success).toBe(false);expect(licenseSchema.safeParse({...license,max_users:0}).success).toBe(false);});
 it('bitiş Türkiye gün sonudur',()=>{expect(licenseExpiry('2026-12-06')).toBe('2026-12-06T20:59:59.000Z');});
});
