import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Catalog } from "../src/anilist/catalog.js";
import { prisma } from "../src/db.js";
import { agent, resetDb, testApp, VALID } from "./helpers.js";
import { FakeAniList, media } from "./fakeAnilist.js";

afterAll(() => prisma.$disconnect());
beforeEach(resetDb);

function fixture() {
  return new FakeAniList().add(
    media(1, "TV", "Saga", 2013, [["SEQUEL", 2], ["SPIN_OFF", 20], ["SIDE_STORY", 30], ["PREQUEL", 10]], {
      title: { romaji: "Saga", english: "The Saga", native: null },
      description: "Synopsis de la saison 1",
      genres: ["Action", "Drama"],
    }),
    media(2, "TV", "Saga 2", 2017, [["PREQUEL", 1], ["SEQUEL", 31], ["PARENT", 11]], { genres: ["Action", "Mystery"] }),
    media(31, "MOVIE", "Saga Movie Bridge", 2018, [["PREQUEL", 2], ["SEQUEL", 3]]),
    media(3, "ONA", "Saga 3", 2019, [["PREQUEL", 31]], { episodes: null, status: "RELEASING" }),
    media(10, "OVA", "Saga OVA zero", 2014, [["SEQUEL", 1]]),
    media(11, "SPECIAL", "Saga Special", 2012, [["PARENT", 2], ["SEQUEL", 12]]),
    media(12, "SPECIAL", "Saga Special 2", 2020, [["PREQUEL", 11]]),
    media(20, "TV", "Saga Academy", 2016, [["SPIN_OFF", 1]]),
    media(30, "MOVIE", "Saga Movie", 2015, [["SIDE_STORY", 1]], { duration: 117, genres: ["Action"] }),
    media(40, "MOVIE", "Lonely Movie", 2001, []),
  );
}

async function loggedIn(anilist: FakeAniList) {
  const a = agent(testApp({ catalog: new Catalog(anilist) }));
  await a.post("/api/auth/register").send(VALID);
  return a;
}

describe("fiche série (RG-12 à RG-15)", () => {
  it("affiche la série complète, quelle que soit la fiche demandée", async () => {
    const a = await loggedIn(fixture());
    for (const id of [1, 2, 3, 10, 12]) {
      const res = await a.get(`/api/series/${id}`);
      expect(res.status, `fiche ${id}`).toBe(200);
      expect(res.body.id).toBe(1);
    }
  });

  it("titre, image, synopsis de la première saison ; genres des saisons", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/series/1");
    expect(res.body).toMatchObject({
      title: "The Saga",
      image: "https://img.example/1.jpg",
      synopsis: "Synopsis de la saison 1",
      genres: ["Action", "Drame", "Mystère"],
    });
  });

  it("saisons puis OAV et spéciaux, chacun par ordre de diffusion (RG-14)", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/series/2");
    expect(res.body.seasons.map((p: { id: number }) => p.id)).toEqual([1, 2, 3]);
    expect(res.body.extras.map((p: { id: number }) => p.id)).toEqual([11, 10, 12]);
    expect(res.body.seasons[2]).toEqual({
      id: 3, title: "Saga 3", format: "ONA", status: "RELEASING", startYear: 2019, episodes: null,
      shownEpisodes: 0, releasedEpisodes: 0, countedEpisodes: 0,
    });
  });

  it("liens vers les films reliés (RG-15) et les spin-offs (RG-13)", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/series/1");
    expect(res.body.films).toEqual([
      { id: 30, title: "Saga Movie", startYear: 2015 },
      { id: 31, title: "Saga Movie Bridge", startYear: 2018 },
    ]);
    expect(res.body.spinOffs).toEqual([{ id: 20, title: "Saga Academy", startYear: 2016 }]);
  });

  it("le spin-off a sa propre fiche, qui ne contient pas la série d'origine", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/series/20");
    expect(res.body.id).toBe(20);
    expect(res.body.seasons.map((p: { id: number }) => p.id)).toEqual([20]);
    expect(res.body.spinOffs).toEqual([{ id: 1, title: "The Saga", startYear: 2013 }]);
  });

  it("un OAV relié à deux séries n'apparaît que sur celle de la saison reliée la plus ancienne (H1)", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Cross A", 2015, [["CHARACTER", 3]]),
      media(2, "TV", "Cross B", 2010, [["CHARACTER", 3]]),
      media(3, "OVA", "Cross OVA", 2016, [["CHARACTER", 1], ["CHARACTER", 2]]),
    );
    const a = await loggedIn(anilist);
    expect((await a.get("/api/series/1")).body.extras).toEqual([]);
    expect((await a.get("/api/series/2")).body.extras.map((p: { id: number }) => p.id)).toEqual([3]);
  });

  it("série d'OAV (H11) : les OAV de la chaîne, sans saison", async () => {
    const anilist = new FakeAniList().add(
      media(50, "OVA", "Hellsing Ultimate 2", 2007, [["PREQUEL", 51]]),
      media(51, "OVA", "Hellsing Ultimate 1", 2006, [["SEQUEL", 50]]),
    );
    const a = await loggedIn(anilist);
    const res = await a.get("/api/series/50");
    expect(res.body.id).toBe(51);
    expect(res.body.seasons).toEqual([]);
    expect(res.body.extras.map((p: { id: number }) => p.id)).toEqual([51, 50]);
  });

  it.each([["30"], ["999"], ["abc"], ["1.5"], ["-1"], ["99999999999"]])("« Page introuvable » pour /api/series/%s", async (id) => {
    const a = await loggedIn(fixture());
    const res = await a.get(`/api/series/${id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Page introuvable" });
  });
});

describe("fiche film (RG-16)", () => {
  it("titre, image, synopsis, genres, durée et séries reliées", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/films/30");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 30,
      title: "Saga Movie",
      image: "https://img.example/30.jpg",
      synopsis: null,
      genres: ["Action"],
      duration: 117,
      startYear: 2015,
      series: [{ id: 1, title: "The Saga", startYear: 2013 }],
      my: { status: null },
    });
  });

  it("un film qui relie deux saisons renvoie vers la série une seule fois", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/films/31");
    expect(res.body.series).toEqual([{ id: 1, title: "The Saga", startYear: 2013 }]);
  });

  it("un film sans série reliée", async () => {
    const a = await loggedIn(fixture());
    const res = await a.get("/api/films/40");
    expect(res.body.series).toEqual([]);
  });

  it("« Page introuvable » pour une fiche qui n'est pas un film", async () => {
    const a = await loggedIn(fixture());
    expect((await a.get("/api/films/1")).status).toBe(404);
  });
});

describe("indisponibilité et accès", () => {
  it("AniList en panne sans cache : message d'indisponibilité (ENF-05)", async () => {
    const anilist = fixture();
    anilist.down = true;
    const a = await loggedIn(anilist);
    const res = await a.get("/api/series/1");
    expect(res.status).toBe(503);
    expect(res.body.error).toBe("Catalogue momentanément indisponible, réessayez dans une minute");
  });

  it("AniList en panne, fiche déjà consultée : servie depuis le cache", async () => {
    const anilist = fixture();
    const a = await loggedIn(anilist);
    const first = await a.get("/api/series/1");
    anilist.down = true;
    const res = await a.get("/api/series/1");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(first.body);
  });

  it.each([["/api/series/1"], ["/api/films/30"]])("%s exige d'être connecté (RG-04)", async (url) => {
    expect((await agent().get(url)).status).toBe(401);
  });
});
