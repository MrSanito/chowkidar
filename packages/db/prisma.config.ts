import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Load root .env and .env.local so Prisma CLI finds DIRECT_URL
config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), "../../.env.local"), override: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
