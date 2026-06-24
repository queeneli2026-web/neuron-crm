/**
 * Database seed.
 *
 * Creates one demo workspace with an owner, a default sales pipeline, a
 * handful of companies / contacts / deals, and a couple of activities.
 * Idempotent: if the seed user already exists, the script exits without
 * mutating data — re-running is safe.
 */
import { PrismaClient, ActivityType, DealStatus } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function main() {
  const email = process.env.SEED_OWNER_EMAIL ?? 'owner@demo.neuroncrm.local';
  const password = process.env.SEED_OWNER_PASSWORD ?? 'demo1234';
  const name = process.env.SEED_OWNER_NAME ?? 'Demo Owner';
  const workspaceName =
    process.env.SEED_WORKSPACE_NAME ?? 'Demo Workspace';

  console.log(`[seed] target owner: ${email}`);

  // 1. Find-or-create the user
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    user = await prisma.user.create({
      data: { email, name, passwordHash },
    });
    console.log(`[seed] created user ${user.id}`);
  } else {
    console.log(`[seed] user already exists, skipping demo data`);
    return;
  }

  // 2. Find-or-create the workspace + membership
  let workspace = await prisma.workspace.findFirst({
    where: { name: workspaceName },
  });
  if (!workspace) {
    const slug = `${slugify(workspaceName)}-${user.id.slice(-6)}`;
    workspace = await prisma.workspace.create({
      data: {
        name: workspaceName,
        slug,
        members: {
          create: { userId: user.id, role: 'owner' },
        },
      },
    });
    console.log(`[seed] created workspace ${workspace.id}`);
  } else {
    // Ensure membership exists.
    await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: workspace.id,
          userId: user.id,
        },
      },
      create: { workspaceId: workspace.id, userId: user.id, role: 'owner' },
      update: {},
    });
  }

  // 3. Default pipeline + stages
  let pipeline = await prisma.pipeline.findFirst({
    where: { workspaceId: workspace.id, isDefault: true },
    include: { stages: { orderBy: { position: 'asc' } } },
  });
  if (!pipeline) {
    pipeline = await prisma.pipeline.create({
      data: {
        workspaceId: workspace.id,
        name: 'Sales',
        isDefault: true,
        stages: {
          create: [
            { workspaceId: workspace.id, name: 'Lead',       position: 0, probability: 10 },
            { workspaceId: workspace.id, name: 'Qualified',  position: 1, probability: 30 },
            { workspaceId: workspace.id, name: 'Proposal',   position: 2, probability: 60 },
            { workspaceId: workspace.id, name: 'Negotiation',position: 3, probability: 80 },
            { workspaceId: workspace.id, name: 'Won',        position: 4, probability: 100 },
          ],
        },
      },
      include: { stages: { orderBy: { position: 'asc' } } },
    });
    console.log(`[seed] created pipeline ${pipeline.id}`);
  }

  // 4. A few companies, contacts, and deals
  const companyDefs = [
    { name: 'Acme Corp',          domain: 'acme.example.com',  industry: 'Manufacturing' },
    { name: 'Globex',             domain: 'globex.example.com',industry: 'Logistics' },
    { name: 'Initech',            domain: 'initech.example.com',industry: 'SaaS' },
  ];

  const companies = [];
  for (const def of companyDefs) {
    const c = await prisma.company.upsert({
      where: { id: `seed-company-${slugify(def.name)}` }, // never matches → always creates
      update: {},
      create: {
        id: `seed-company-${slugify(def.name)}`,
        workspaceId: workspace.id,
        ...def,
      },
    });
    companies.push(c);
  }

  const contactDefs = [
    { firstName: 'Alice', lastName: 'Anderson', email: 'alice@acme.example.com',  title: 'CEO',         companyIdx: 0 },
    { firstName: 'Bob',   lastName: 'Brown',    email: 'bob@globex.example.com',  title: 'COO',         companyIdx: 1 },
    { firstName: 'Carol', lastName: 'Chen',     email: 'carol@initech.example.com',title: 'VP Sales',   companyIdx: 2 },
  ];

  const contacts = [];
  for (const def of contactDefs) {
    const c = await prisma.contact.upsert({
      where: { id: `seed-contact-${slugify(def.email ?? def.firstName)}` },
      update: {},
      create: {
        id: `seed-contact-${slugify(def.email ?? def.firstName)}`,
        workspaceId: workspace.id,
        companyId: companies[def.companyIdx].id,
        firstName: def.firstName,
        lastName: def.lastName,
        email: def.email,
        title: def.title,
        ownerId: user.id,
      },
    });
    contacts.push(c);
  }

  const stages = pipeline.stages;
  const dealDefs = [
    { name: 'Acme — annual license',  companyIdx: 0, contactIdx: 0, stageIdx: 2, amount: 2400000 },
    { name: 'Globex — pilot',         companyIdx: 1, contactIdx: 1, stageIdx: 1, amount: 480000 },
    { name: 'Initech — expansion',    companyIdx: 2, contactIdx: 2, stageIdx: 3, amount: 960000 },
  ];
  for (const def of dealDefs) {
    await prisma.deal.upsert({
      where: { id: `seed-deal-${slugify(def.name)}` },
      update: {},
      create: {
        id: `seed-deal-${slugify(def.name)}`,
        workspaceId: workspace.id,
        pipelineId: pipeline.id,
        stageId: stages[def.stageIdx].id,
        name: def.name,
        companyId: companies[def.companyIdx].id,
        primaryContactId: contacts[def.contactIdx].id,
        ownerId: user.id,
        amount: def.amount,
        currency: 'USD',
        status: DealStatus.open,
      },
    });
  }

  // 5. A couple of activities
  await prisma.activity.create({
    data: {
      workspaceId: workspace.id,
      type: ActivityType.note,
      subject: 'Seeded workspace ready',
      body: 'Welcome to your demo NeuronCRM workspace.',
      ownerId: user.id,
    },
  });

  console.log('[seed] done.');
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
