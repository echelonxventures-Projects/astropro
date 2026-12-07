import { PrismaClient, UserRole, ConsultantStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const SUPER_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@example.com';
const SUPER_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD;

async function main() {
  // Create super admin
  const passwordHash = SUPER_ADMIN_PASSWORD
    ? await bcrypt.hash(SUPER_ADMIN_PASSWORD, 12)
    : null;

  const admin = await prisma.user.upsert({
    where: { email: SUPER_ADMIN_EMAIL },
    update: {},
    create: {
      email: SUPER_ADMIN_EMAIL,
      firstName: 'Platform',
      lastName: 'Admin',
      role: UserRole.SUPER_ADMIN,
      status: 'ACTIVE',
      emailVerified: true,
      passwordHash,
    },
  });

  if (!passwordHash) {
    console.warn(
      'SEED_ADMIN_PASSWORD not set: admin user created WITHOUT a password. ' +
        'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD and re-run to enable login.',
    );
  }

  await prisma.consultantApplication.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      userId: admin.id,
      status: ConsultantStatus.PENDING,
    },
  });

  console.log('Seed completed: super admin ensured.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });