import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  // Create test users
  const passwordHash = await bcrypt.hash('Test123!@#', 12);

  // Verified user for login testing
  const verifiedUser = await prisma.user.upsert({
    where: { email: 'verified@example.com' },
    update: {},
    create: {
      email: 'verified@example.com',
      phone: '+380501234567',
      passwordHash,
      firstName: 'Verified',
      lastName: 'User',
      birthDate: new Date('1990-01-15'),
      isVerified: true,
    },
  });
  console.log(`Created verified user: ${verifiedUser.email}`);

  // Unverified user for verification flow testing
  const unverifiedUser = await prisma.user.upsert({
    where: { email: 'unverified@example.com' },
    update: {},
    create: {
      email: 'unverified@example.com',
      phone: '+380507654321',
      passwordHash,
      firstName: 'Unverified',
      lastName: 'User',
      birthDate: new Date('1995-06-20'),
      isVerified: false,
      verificationCode: '123456',
      verificationCodeExpiry: new Date(Date.now() + 15 * 60 * 1000), // 15 min
    },
  });
  console.log(`Created unverified user: ${unverifiedUser.email}`);

  // Locked user for lockout testing
  const lockedUser = await prisma.user.upsert({
    where: { email: 'locked@example.com' },
    update: {},
    create: {
      email: 'locked@example.com',
      passwordHash,
      firstName: 'Locked',
      lastName: 'User',
      birthDate: new Date('1988-03-10'),
      isVerified: true,
      isLocked: true,
      lockExpiry: new Date(Date.now() + 15 * 60 * 1000), // 15 min
      failedLoginAttempts: 5,
    },
  });
  console.log(`Created locked user: ${lockedUser.email}`);

  console.log('Seeding complete!');
}

main()
  .catch((e) => {
    console.error('Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
