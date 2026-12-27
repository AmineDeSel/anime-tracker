import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { agent, resetDb, testApp, VALID } from "./helpers.js";

const LOGIN_FAILED = "Identifiant ou mot de passe incorrect";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

function register(body: object, app = testApp()) {
  return request(app).post("/api/auth/register").send(body);
}

describe("inscription (RG-01, RG-02)", () => {
  it("crée le compte, le connecte et renvoie 201", async () => {
    const a = agent();
    const res = await a.post("/api/auth/register").send(VALID);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ user: { username: "amine_qa" } });
    expect(res.headers["set-cookie"]?.[0]).toMatch(/^sid=.+HttpOnly.+SameSite=Lax/);
    const me = await a.get("/api/auth/me");
    expect(me.status).toBe(200);
  });

  it.each([
    ["ab", "2 caractères"],
    ["a".repeat(21), "21 caractères"],
    ["amine qa", "espace"],
    ["amine-qa", "tiret"],
    ["aminé", "lettre accentuée"],
    ["", "vide"],
  ])("refuse le nom « %s » (%s)", async (username) => {
    const res = await register({ username, password: VALID.password });
    expect(res.status).toBe(400);
    expect(res.body.fields.username).toMatch(/3 à 20 caractères/);
  });

  it.each([["abc"], ["a".repeat(20)], ["A_1"], ["___"]])("accepte le nom « %s »", async (username) => {
    const res = await register({ username, password: VALID.password });
    expect(res.status).toBe(201);
  });

  it.each([
    ["abcdef1", "7 caractères"],
    ["abcdefgh", "sans chiffre"],
    ["12345678", "sans lettre"],
    ["", "vide"],
  ])("refuse le mot de passe « %s » (%s)", async (password) => {
    const res = await register({ username: VALID.username, password });
    expect(res.status).toBe(400);
    expect(res.body.fields.password).toMatch(/au moins 8 caractères/);
  });

  it.each([["abcdefg1"], ["1234567é"], ["a".repeat(127) + "1"]])("accepte le mot de passe « %s »", async (password) => {
    const res = await register({ username: VALID.username, password });
    expect(res.status).toBe(201);
  });

  it("refuse un mot de passe de plus de 128 caractères", async () => {
    const res = await register({ username: VALID.username, password: "a".repeat(128) + "1" });
    expect(res.status).toBe(400);
    expect(res.body.fields.password).toMatch(/128/);
  });

  it("refuse un nom déjà pris, y compris avec une autre casse", async () => {
    await register(VALID);
    const res = await register({ username: "AMINE_QA", password: "autremdp22" });
    expect(res.status).toBe(409);
    expect(res.body.fields.username).toBe("Ce nom d'utilisateur est déjà pris.");
    expect(await prisma.user.count()).toBe(1);
  });

  it("ne stocke jamais le mot de passe en clair (ENF-06)", async () => {
    await register(VALID);
    const user = await prisma.user.findFirstOrThrow();
    expect(user.passwordHash).not.toContain(VALID.password);
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("refuse un corps qui n'est pas du JSON valide sans fuite technique", async () => {
    const res = await request(testApp())
      .post("/api/auth/register")
      .set("Content-Type", "application/json")
      .send("{pas du json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Requête invalide" });
  });
});

describe("connexion (RG-38, RG-03)", () => {
  beforeEach(async () => {
    await register(VALID);
  });

  it("connecte avec les bons identifiants", async () => {
    const a = agent();
    const res = await a.post("/api/auth/login").send(VALID);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { username: "amine_qa" } });
    expect((await a.get("/api/auth/me")).status).toBe(200);
  });

  it("accepte le nom avec une autre casse", async () => {
    const res = await request(testApp()).post("/api/auth/login").send({ ...VALID, username: "Amine_QA" });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe("amine_qa");
  });

  it.each([
    [{ username: VALID.username, password: "mauvais123" }, "mauvais mot de passe"],
    [{ username: "inconnu", password: VALID.password }, "nom inconnu"],
    [{ username: VALID.username, password: VALID.password.toUpperCase() }, "casse du mot de passe"],
    [{ username: "", password: "" }, "champs vides"],
    [{}, "champs absents"],
  ])("renvoie le même message générique : %j (%s)", async (body: object, _cas: string) => {
    const res = await request(testApp()).post("/api/auth/login").send(body);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: LOGIN_FAILED });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("remplace la session existante à chaque connexion", async () => {
    const a = agent();
    await a.post("/api/auth/login").send(VALID);
    await a.post("/api/auth/login").send(VALID);
    // une session pour l'inscription (agent jetable) + une seule pour cet agent
    expect(await prisma.session.count()).toBe(2);
  });

  it("bloque après trop d'échecs, sans compter les réussites", async () => {
    const app = testApp({ authLimits: { loginFailures: 3, registrations: 1000 } });
    const bad = { username: VALID.username, password: "mauvais123" };
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post("/api/auth/login").send(bad)).status).toBe(401);
    }
    const res = await request(app).post("/api/auth/login").send(VALID);
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("Trop de tentatives. Réessayez dans quelques minutes.");
  });
});

describe("limite d'inscriptions (ENF-08)", () => {
  it("refuse l'inscription au-delà du seuil avec le même message", async () => {
    const app = testApp({ authLimits: { loginFailures: 1000, registrations: 2 } });
    expect((await register({ username: "user_1", password: "motdepasse1" }, app)).status).toBe(201);
    expect((await register({ username: "user_2", password: "motdepasse1" }, app)).status).toBe(201);
    const res = await register({ username: "user_3", password: "motdepasse1" }, app);
    expect(res.status).toBe(429);
    expect(res.body.error).toBe("Trop de tentatives. Réessayez dans quelques minutes.");
    expect(await prisma.user.count()).toBe(2);
  });
});

describe("déconnexion (RG-06)", () => {
  it("ferme la session côté serveur", async () => {
    const a = agent();
    await a.post("/api/auth/register").send(VALID);
    const res = await a.post("/api/auth/logout");
    expect(res.status).toBe(204);
    expect((await a.get("/api/auth/me")).status).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("répond 204 même sans être connecté", async () => {
    const res = await request(testApp()).post("/api/auth/logout");
    expect(res.status).toBe(204);
  });

  it("un cookie volé avant la déconnexion ne sert plus à rien", async () => {
    const a = agent();
    const reg = await a.post("/api/auth/register").send(VALID);
    const cookie = reg.headers["set-cookie"]![0]!.split(";")[0]!;
    await a.post("/api/auth/logout");
    const res = await request(testApp()).get("/api/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(401);
  });
});

describe("routes protégées (RG-04)", () => {
  it("/api/auth/me répond 401 sans session", async () => {
    const res = await request(testApp()).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("refuse un jeton inventé", async () => {
    const res = await request(testApp()).get("/api/auth/me").set("Cookie", "sid=jeton-invente");
    expect(res.status).toBe(401);
  });

  it("refuse une session expirée", async () => {
    const a = agent();
    await a.post("/api/auth/register").send(VALID);
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await a.get("/api/auth/me")).status).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("protection CSRF", () => {
  it("refuse une requête de modification venant d'un autre site", async () => {
    const res = await request(testApp())
      .post("/api/auth/register")
      .set("Origin", "https://site-malveillant.example")
      .send(VALID);
    expect(res.status).toBe(403);
    expect(await prisma.user.count()).toBe(0);
  });

  it("accepte une requête du même site", async () => {
    const res = await request(testApp())
      .post("/api/auth/register")
      .set("Host", "localhost:5173")
      .set("Origin", "http://localhost:5173")
      .send(VALID);
    expect(res.status).toBe(201);
  });
});
