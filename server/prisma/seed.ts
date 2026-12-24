import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { generateApiKey } from '../src/common/utils/messaging.utils';

const prisma = new PrismaClient();

const DEFAULT_PLANS = [
  {
    slug: 'free',
    name: 'Free',
    description: 'For testing and solo projects getting started with WhatsApp automation.',
    priceMonthlyCents: 0,
    maxDevices: 1,
    maxMessagesPerMonth: 500,
    maxCampaignsPerMonth: 5,
    maxAutoReplies: 5,
    webhooksEnabled: true,
    apiEnabled: true,
  },
  {
    slug: 'starter',
    name: 'Starter',
    description: 'For growing businesses running regular campaigns and REST API integrations.',
    priceMonthlyCents: 1900,
    maxDevices: 3,
    maxMessagesPerMonth: 10000,
    maxCampaignsPerMonth: 50,
    maxAutoReplies: 50,
    webhooksEnabled: true,
    apiEnabled: true,
  },
  {
    slug: 'pro',
    name: 'Pro',
    description: 'High-volume multi-device WhatsApp gateway with generous SaaS limits.',
    priceMonthlyCents: 4900,
    maxDevices: 15,
    maxMessagesPerMonth: 100000,
    maxCampaignsPerMonth: 500,
    maxAutoReplies: 500,
    webhooksEnabled: true,
    apiEnabled: true,
  },
  {
    slug: 'enterprise',
    name: 'Enterprise',
    description: 'Unlimited WhatsApp devices, messages, bulk campaigns, and auto-replies with zero limits.',
    priceMonthlyCents: 9900,
    maxDevices: -1,
    maxMessagesPerMonth: -1,
    maxCampaignsPerMonth: -1,
    maxAutoReplies: -1,
    webhooksEnabled: true,
    apiEnabled: true,
  },
];

async function main() {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      update: {
        name: plan.name,
        description: plan.description,
        priceMonthlyCents: plan.priceMonthlyCents,
        maxDevices: plan.maxDevices,
        maxMessagesPerMonth: plan.maxMessagesPerMonth,
        maxCampaignsPerMonth: plan.maxCampaignsPerMonth,
        maxAutoReplies: plan.maxAutoReplies,
        webhooksEnabled: plan.webhooksEnabled,
        apiEnabled: plan.apiEnabled,
        isActive: true,
      },
      create: plan,
    });
  }

  const proPlan = await prisma.plan.findUniqueOrThrow({ where: { slug: 'pro' } });

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@wacloud.local').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123456';
  const adminName = process.env.ADMIN_NAME || 'Platform Admin';

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await prisma.user.create({
      data: {
        email: adminEmail,
        name: adminName,
        passwordHash,
        role: 'admin',
        apiKey: generateApiKey(),
        subscription: {
          create: {
            planId: proPlan.id,
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        },
      },
    });
    console.log(`Seeded default admin account: ${adminEmail}`);
  } else {
    console.log(`Admin account already exists: ${adminEmail}`);
  }

  console.log('Seeded SaaS plans: free, starter, pro, enterprise');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
