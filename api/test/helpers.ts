import request from "supertest";
import { createApp, type AppDeps } from "../src/app.js";
import { prisma } from "../src/db.js";
import { Catalog } from "../src/anilist/catalog.js";
import { FakeAniList } from "./fakeAnilist.js";

export function testApp(deps: Partial<AppDeps> = {}) {
  return createApp({
    checkDb: async () => {},
    authLimits: { loginFailures: 1000, registrations: 1000 },
    catalog: new Catalog(new FakeAniList()),
    ...deps,
  });
}

export async function resetDb() {
  await prisma.$executeRawUnsafe('TRUNCATE "watched_episodes", "user_series", "user_films", "sessions", "users", "anilist_media", "anilist_queries" RESTART IDENTITY CASCADE');
}

/** Un agent garde les cookies entre les requêtes, comme un navigateur. */
export function agent(app = testApp()) {
  return request.agent(app);
}

export const VALID = { username: "amine_qa", password: "motdepasse1" };
