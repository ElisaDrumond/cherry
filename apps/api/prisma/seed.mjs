import process from "node:process";
import { PrismaService } from "../dist/database/prisma.service.js";
import { seedDevelopmentFixtures } from "../dist/database/development-fixtures.js";

const prisma = new PrismaService();
try {
  await prisma.$connect();
  await seedDevelopmentFixtures(prisma);
  process.stdout.write(
    "Development fixtures are available. Existing rows were preserved.\n",
  );
} catch {
  process.stderr.write(
    "Development seed failed. Check database configuration and migrations.\n",
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
