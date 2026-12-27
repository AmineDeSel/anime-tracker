import request from "supertest";
import { createApp, type AppDeps } from "../src/app.js";
import { prisma } from "../src/db.js";

export function testApp(deps: Partial<AppDeps> = {}) {
  return createApp({
    checkDb: async () => {},
    authLimits: { loginFailures: 1000, registrations: 1000 },
    ...deps,
  });
}

export async function resetDb() {
  await prisma.$executeRawUnsafe('TRUNCATE "sessions", "users" RESTART IDENTITY CASCADE');
}

/** Un agent garde les cookies entre les requêtes, comme un navigateur. */
export function agent(app = testApp()) {
  return request.agent(app);
}

export const VALID = { username: "amine_qa", password: "motdepasse1" };
