import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env['DATABASE_URL'] ?? '',
});
const prisma = new PrismaClient({ adapter });

export const DEFAULT_SPECIALIZATIONS = [
  { slug: 'general-physician', nameEn: 'General Physician', nameUr: 'جنرل فزیشن' },
  { slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
  { slug: 'cardiologist', nameEn: 'Cardiologist', nameUr: 'ماہر قلب' },
  { slug: 'dermatologist', nameEn: 'Dermatologist', nameUr: 'ماہر جلد' },
  { slug: 'gynecologist', nameEn: 'Gynecologist', nameUr: 'ماہر امراض نسواں' },
  { slug: 'orthopedic-surgeon', nameEn: 'Orthopedic Surgeon', nameUr: 'ماہر ہڈیاں و جوڑ' },
  { slug: 'neurologist', nameEn: 'Neurologist', nameUr: 'ماہر اعصاب' },
  { slug: 'ent-specialist', nameEn: 'ENT Specialist', nameUr: 'ماہر ناک کان گلا' },
  { slug: 'dentist', nameEn: 'Dentist', nameUr: 'ڈینٹسٹ' },
  { slug: 'psychiatrist', nameEn: 'Psychiatrist', nameUr: 'ماہر نفسیات' },
  { slug: 'ophthalmologist', nameEn: 'Ophthalmologist', nameUr: 'ماہر امراض چشم' },
  { slug: 'gastroenterologist', nameEn: 'Gastroenterologist', nameUr: 'ماہر امراض معدہ' },
  { slug: 'pulmonologist', nameEn: 'Pulmonologist', nameUr: 'ماہر امراض سینہ' },
  { slug: 'urologist', nameEn: 'Urologist', nameUr: 'ماہر یورولوجی' },
];

async function main(): Promise<void> {
  for (const spec of DEFAULT_SPECIALIZATIONS) {
    await prisma.specialization.upsert({
      where: { slug: spec.slug },
      update: { nameEn: spec.nameEn, nameUr: spec.nameUr },
      create: spec,
    });
  }

  await prisma.systemSetting.upsert({
    where: { settingKey: 'suspension.min_average' },
    update: {},
    create: {
      settingKey: 'suspension.min_average',
      settingValue: { threshold: 2.5, minRatings: 20 },
    },
  });

  console.warn(`Seeded ${DEFAULT_SPECIALIZATIONS.length} specializations and system settings.`);
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
