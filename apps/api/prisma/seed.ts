import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function nextLagosMidnight() {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d;
}

async function main() {
  const adminEmail = "hikefrm@gmail.com";
  const passwordHash = await bcrypt.hash("AudioDropAdmin2026!", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: "admin",
      passwordHash
    },
    create: {
      email: adminEmail,
      phone: "+2348145252265",
      displayName: "Admin",
      role: "admin",
      passwordHash,
      usageResetAt: nextLagosMidnight()
    }
  });

  console.log(`[Seed] Admin user seeded successfully: ${adminUser.email}`);

  const systemConfig = await prisma.systemConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      freeDailyLimit: 5,
      freeMaxDurationSeconds: 300,
      freeMaxFileSizeBytes: BigInt(104857600),
      proMaxDurationSeconds: 7200,
      proMaxFileSizeBytes: BigInt(524288000),
      paymentGateways: {
        paystack: { publicKey: "", secretKey: "" },
        flutterwave: { publicKey: "", secretKey: "" },
        stripe: { publicKey: "", secretKey: "" }
      }
    }
  });

  console.log("[Seed] SystemConfig seeded successfully:", systemConfig.id);
}

main()
  .catch((e) => {
    console.error("[Seed] Error during database seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
