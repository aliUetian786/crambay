/**
 * Seed: one admin, sample universities/departments/subjects, default settings.
 * With SEED_DEMO=true (default in development) also a demo seller, demo buyer and sample notes.
 *
 *   npm run seed -w @noteloop/api
 */
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';
import * as bcrypt from 'bcryptjs';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

const envFile = path.resolve(__dirname, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const prisma = new PrismaClient();

const CATALOG: Record<string, Record<string, [string, string][]>> = {
  'National University of Sciences and Technology (NUST)': {
    'Computer Science': [
      ['Data Structures and Algorithms', 'CS-250'],
      ['Operating Systems', 'CS-330'],
      ['Database Systems', 'CS-220'],
      ['Artificial Intelligence', 'CS-470'],
      ['Computer Networks', 'CS-340'],
    ],
    'Electrical Engineering': [
      ['Circuit Analysis', 'EE-111'],
      ['Signals and Systems', 'EE-232'],
      ['Digital Logic Design', 'EE-221'],
    ],
    'Business Administration': [
      ['Principles of Marketing', 'MKT-101'],
      ['Financial Accounting', 'ACC-101'],
    ],
  },
  'Lahore University of Management Sciences (LUMS)': {
    'Computer Science': [
      ['Programming Fundamentals', 'CS-100'],
      ['Discrete Mathematics', 'CS-210'],
      ['Software Engineering', 'CS-360'],
    ],
    Economics: [
      ['Microeconomics', 'ECON-100'],
      ['Macroeconomics', 'ECON-110'],
      ['Econometrics', 'ECON-230'],
    ],
  },
  'FAST National University (FAST-NUCES)': {
    'Computer Science': [
      ['Object Oriented Programming', 'CS-217'],
      ['Theory of Automata', 'CS-301'],
      ['Compiler Construction', 'CS-401'],
    ],
    'Software Engineering': [
      ['Software Requirements Engineering', 'SE-201'],
      ['Software Quality Engineering', 'SE-401'],
    ],
  },
  'COMSATS University Islamabad': {
    'Computer Science': [
      ['Calculus and Analytical Geometry', 'MTH-104'],
      ['Linear Algebra', 'MTH-231'],
    ],
    'Electrical Engineering': [['Electronics I', 'EEE-231']],
  },
  'University of the Punjab': {
    Mathematics: [
      ['Real Analysis', 'MATH-301'],
      ['Differential Equations', 'MATH-221'],
    ],
    Physics: [
      ['Classical Mechanics', 'PHY-201'],
      ['Quantum Mechanics', 'PHY-401'],
    ],
  },
};

async function samplePdf(title: string, subject: string, pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 772, width: 595, height: 70, color: rgb(0.31, 0.27, 0.9) });
    page.drawText(title, { x: 40, y: 800, size: 20, font: bold, color: rgb(1, 1, 1) });
    page.drawText(`${subject}  -  Page ${i} of ${pages}`, { x: 40, y: 740, size: 12, font, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(i === 1 ? 'Overview & key definitions' : `Chapter ${i - 1}: worked examples and summaries`, {
      x: 40, y: 700, size: 16, font: bold, color: rgb(0.1, 0.1, 0.15),
    });
    for (let l = 0; l < 26; l++) {
      page.drawText(`${l + 1}. Sample lecture note line ${l + 1} for ${subject}. Important exam point to remember.`, {
        x: 40, y: 660 - l * 22, size: 10.5, font, color: rgb(0.2, 0.2, 0.25),
      });
    }
  }
  return Buffer.from(await doc.save());
}

async function putNoteFile(key: string, data: Buffer) {
  if (process.env.STORAGE_DRIVER === 'supabase') {
    const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const bucket = process.env.SUPABASE_BUCKET_NOTES || 'notes';
    const { data: b } = await client.storage.getBucket(bucket);
    if (!b) await client.storage.createBucket(bucket, { public: false });
    const { error } = await client.storage.from(bucket).upload(key, data, { contentType: 'application/pdf', upsert: true });
    if (error) throw error;
    return;
  }
  const full = path.resolve(path.resolve(__dirname, '..'), process.env.LOCAL_STORAGE_DIR || './storage', 'notes', key);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, data);
  writeFileSync(`${full}.meta`, JSON.stringify({ contentType: 'application/pdf' }));
}

async function main() {
  // ---- catalog
  for (const [uniName, depts] of Object.entries(CATALOG)) {
    const uni = await prisma.university.upsert({ where: { name: uniName }, update: {}, create: { name: uniName } });
    for (const [deptName, subjects] of Object.entries(depts)) {
      const dept = await prisma.department.upsert({
        where: { universityId_name: { universityId: uni.id, name: deptName } },
        update: {},
        create: { universityId: uni.id, name: deptName },
      });
      for (const [name, code] of subjects) {
        await prisma.subject.upsert({
          where: { departmentId_name: { departmentId: dept.id, name } },
          update: { code },
          create: { departmentId: dept.id, name, code },
        });
      }
    }
  }
  console.log(`✓ Catalog: ${Object.keys(CATALOG).length} universities`);

  // ---- admin
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@noteloop.app').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin12345';
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'ADMIN', isBlocked: false, deletedAt: null },
    create: {
      email: adminEmail,
      name: process.env.SEED_ADMIN_NAME || 'NoteLoop Admin',
      passwordHash: await bcrypt.hash(adminPassword, 12),
      role: 'ADMIN',
      emailVerified: true,
    },
  });
  console.log(`✓ Admin: ${adminEmail} / ${adminPassword}`);

  // ---- settings
  const defaults: Record<string, unknown> = {
    paymentAccounts: [
      { id: 'jazzcash', method: 'JazzCash', accountTitle: 'NoteLoop', accountNumber: '0300-0000000' },
      { id: 'easypaisa', method: 'Easypaisa', accountTitle: 'NoteLoop', accountNumber: '0345-0000000' },
      { id: 'bank', method: 'Bank Transfer', accountTitle: 'NoteLoop Pvt Ltd', accountNumber: 'PK00MEZN0000000000000000', bankName: 'Meezan Bank' },
    ],
    paymentInstructions:
      'Send the exact amount to one of the accounts below and note your order number. Then upload the payment screenshot here, or send it to us on WhatsApp with your order number. An admin will verify it, usually within a few hours.',
    defaultPreviewPages: 2,
    // Placeholder: set the real number in Admin -> Settings (digits with country code).
    whatsappNumber: process.env.SEED_WHATSAPP_NUMBER ?? '923000000000',
  };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value: value as object } });
  }
  console.log('✓ Settings');

  // ---- demo data
  const demo = process.env.SEED_DEMO ? process.env.SEED_DEMO === 'true' : process.env.NODE_ENV !== 'production';
  if (!demo) return;

  const nust = await prisma.university.findUniqueOrThrow({ where: { name: 'National University of Sciences and Technology (NUST)' } });
  const cs = await prisma.department.findUniqueOrThrow({ where: { universityId_name: { universityId: nust.id, name: 'Computer Science' } } });
  const csSubjects = await prisma.subject.findMany({ where: { departmentId: cs.id }, orderBy: { name: 'asc' } });
  const pw = await bcrypt.hash('Demo12345', 12);

  const seller = await prisma.user.upsert({
    where: { email: 'seller@noteloop.app' },
    update: {},
    create: {
      email: 'seller@noteloop.app', name: 'Sara Senior', passwordHash: pw, role: 'SELLER', emailVerified: true, canViewSalesStats: true,
      universityId: nust.id, departmentId: cs.id, subjects: { create: csSubjects.slice(0, 3).map((s) => ({ subjectId: s.id })) },
    },
  });
  await prisma.user.upsert({
    where: { email: 'buyer@noteloop.app' },
    update: {},
    create: {
      email: 'buyer@noteloop.app', name: 'Bilal Junior', passwordHash: pw, role: 'BUYER', emailVerified: true,
      universityId: nust.id, departmentId: cs.id, subjects: { create: csSubjects.slice(0, 2).map((s) => ({ subjectId: s.id })) },
    },
  });

  const existing = await prisma.note.count({ where: { sellerId: seller.id } });
  if (!existing) {
    const samples = [
      { title: 'Complete DSA Mid-term Notes', subject: csSubjects.find((s) => s.name.startsWith('Data'))!, price: 499, semester: 3, pages: 8, featured: true },
      { title: 'Operating Systems — Final Exam Summary', subject: csSubjects.find((s) => s.name.startsWith('Operating'))!, price: 699, semester: 5, pages: 10, featured: true },
      { title: 'Database Systems: SQL & Normalization', subject: csSubjects.find((s) => s.name.startsWith('Database'))!, price: 399, semester: 4, pages: 6, featured: false },
    ];
    for (const s of samples) {
      const key = `${seller.id}/seed-${s.subject.id}.pdf`;
      const pdf = await samplePdf(s.title, s.subject.name, s.pages);
      await putNoteFile(key, pdf);
      await prisma.note.create({
        data: {
          sellerId: seller.id, title: s.title,
          description: `Neatly organised ${s.subject.name} notes covering every lecture, solved past papers and quick revision sheets.`,
          universityId: nust.id, departmentId: cs.id, subjectId: s.subject.id, semester: s.semester,
          sellerPrice: s.price, price: s.price, fileKey: key, fileSize: pdf.length, pageCount: s.pages, previewPages: 2,
          status: 'APPROVED', isFeatured: s.featured, reviewedAt: new Date(),
        },
      });
    }
  }
  console.log('✓ Demo users: seller@noteloop.app / buyer@noteloop.app (password Demo12345) + sample notes');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
