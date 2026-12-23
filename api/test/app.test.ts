import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("socle de l'API", () => {
  it("GET /api/health répond ok quand la base est joignable", async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", database: "ok" });
  });

  it("GET /api/health répond 503 quand la base ne répond pas", async () => {
    const app = createApp({
      checkDb: async () => {
        throw new Error("connexion refusée");
      },
    });
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body.database).toBe("unreachable");
  });

  it("une route inconnue renvoie 404 en JSON", async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get("/api/nexiste-pas");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Ressource introuvable" });
  });

  it("n'expose pas l'en-tête X-Powered-By", async () => {
    const app = createApp({ checkDb: async () => {} });
    const res = await request(app).get("/api/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
