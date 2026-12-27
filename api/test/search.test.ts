import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Catalog } from "../src/anilist/catalog.js";
import { prisma } from "../src/db.js";
import { agent, resetDb, testApp, VALID } from "./helpers.js";
import { FakeAniList, media } from "./fakeAnilist.js";

afterAll(() => prisma.$disconnect());

// Jeu de données inspiré d'Attack on Titan (fiches et relations réelles simplifiées).
function aotFixture() {
  return new FakeAniList().add(
    media(16498, "TV", "Shingeki no Kyojin", 2013, [["SEQUEL", 20958], ["PREQUEL", 20811], ["SPIN_OFF", 21281], ["SIDE_STORY", 19000]], {
      title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: "進撃の巨人" },
    }),
    media(20958, "TV", "Shingeki no Kyojin Season 2", 2017, [["PREQUEL", 16498], ["SEQUEL", 99147], ["PARENT", 110640]]),
    media(99147, "TV", "Shingeki no Kyojin Season 3", 2018, [["PREQUEL", 20958], ["SEQUEL", 104578]]),
    media(104578, "TV", "Shingeki no Kyojin Season 3 Part 2", 2019, [["PREQUEL", 99147]]),
    media(20811, "OVA", "Shingeki no Kyojin: Kuinaki Sentaku", 2014, [["SEQUEL", 16498]]), // OAV relié par « suite » (H1)
    media(110640, "SPECIAL", "Shingeki no Kyojin: Kyojin Taisen", 2017, [["PARENT", 20958]]), // spécial relié par « parent » (H1)
    media(18397, "OVA", "Shingeki no Kyojin OVA", 2013, []), // OAV relié à aucune saison (H11)
    media(21281, "TV", "Shingeki! Kyojin Chuugakkou", 2015, [["SPIN_OFF", 16498]]), // spin-off (RG-13)
    media(19000, "MOVIE", "Shingeki no Kyojin Movie", 2014, [["SIDE_STORY", 16498]]), // film relié (RG-15)
    media(20590, "TV", "Shingeki no Bahamut: GENESIS", 2014, []),
    media(5000, "TV", "Kyojin no Hoshi", 1968, []), // renvoyé par la recherche approximative, sans le texte
    media(6000, "TV", "Shingeki no Adult", 2010, [], { isAdult: true }),
  );
}

async function loggedIn(anilist: FakeAniList, now?: () => Date) {
  const a = agent(testApp({ catalog: new Catalog(anilist, { now }) }));
  await a.post("/api/auth/register").send(VALID);
  return a;
}

beforeEach(resetDb);

describe("regroupement en séries (RG-09, RG-12, RG-13, RG-15, H1, H11)", () => {
  it("une seule entrée par série, identifiée par sa première saison", async () => {
    const anilist = aotFixture();
    anilist.results = [104578, 20958, 16498, 99147, 20811, 110640];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([
      { kind: "series", id: 16498, title: "Attack on Titan", image: "https://img.example/16498.jpg", startYear: 2013, myStatus: null },
    ]);
  });

  it("explore les suites de proche en proche à partir de la dernière saison", async () => {
    const anilist = aotFixture();
    anilist.results = [104578];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "part 2" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([16498]);
  });

  it("le spin-off, le film et l'OAV isolé ont chacun leur entrée", async () => {
    const anilist = aotFixture();
    anilist.results = [16498, 21281, 19000, 18397, 20590];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(res.body.items.map((i: { kind: string; id: number }) => `${i.kind}:${i.id}`)).toEqual([
      "series:16498",
      "series:21281",
      "film:19000",
      "series:18397",
      "series:20590",
    ]);
  });

  it("deux saisons reliées par l'intermédiaire d'un film forment une seule série, sans le film (RG-12 V1.6)", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Kimetsu S1", 2019, [["SEQUEL", 2]]),
      media(2, "MOVIE", "Kimetsu Movie", 2020, [["PREQUEL", 1], ["SEQUEL", 3]]),
      media(3, "TV", "Kimetsu S2", 2021, [["PREQUEL", 2]]),
    );
    anilist.results = [3, 2, 1];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "kimetsu" });
    expect(res.body.items.map((i: { kind: string; id: number }) => `${i.kind}:${i.id}`)).toEqual(["series:1", "film:2"]);
  });

  it("deux saisons reliées par l'intermédiaire d'un OAV forment une seule série", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Saga S1", 2010, [["SEQUEL", 2]]),
      media(2, "OVA", "Saga OVA", 2011, [["PREQUEL", 1], ["SEQUEL", 3]]),
      media(3, "TV", "Saga S2", 2012, [["PREQUEL", 2]]),
    );
    anilist.results = [3];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "saga" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([1]);
  });

  it("deux films à la suite ne relient pas deux saisons", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Long S1", 2010, [["SEQUEL", 2]]),
      media(2, "MOVIE", "Long Movie 1", 2011, [["PREQUEL", 1], ["SEQUEL", 3]]),
      media(3, "MOVIE", "Long Movie 2", 2012, [["PREQUEL", 2], ["SEQUEL", 4]]),
      media(4, "TV", "Long S2", 2013, [["PREQUEL", 3]]),
    );
    anilist.results = [4];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "long" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([4]);
  });

  it("un spécial relié seulement à un spécial rattaché rejoint la série (H1 V1.6)", async () => {
    const anilist = aotFixture().add(
      media(146984, "SPECIAL", "Shingeki Final Chapters 1", 2023, [["PREQUEL", 104578], ["SEQUEL", 162314]]),
      media(162314, "SPECIAL", "Shingeki Final Chapters 2", 2023, [["PREQUEL", 146984]]),
    );
    anilist.results = [162314];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "final chapters" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([16498]);
  });

  it("une chaîne d'OAV reliée à aucune saison forme une seule série, identifiée par la plus ancienne (H11)", async () => {
    const anilist = new FakeAniList().add(
      media(10, "OVA", "Hellsing Ultimate 2", 2007, [["PREQUEL", 11]]),
      media(11, "OVA", "Hellsing Ultimate 1", 2006, [["SEQUEL", 10]]),
    );
    anilist.results = [10, 11];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "hellsing" });
    expect(res.body.items).toEqual([expect.objectContaining({ kind: "series", id: 11, startYear: 2006 })]);
  });

  it("un OAV relié à deux séries rejoint celle de la saison reliée la plus ancienne", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Cross A", 2015),
      media(2, "TV", "Cross B", 2010),
      media(3, "OVA", "Cross OVA", 2016, [["CHARACTER", 1], ["CHARACTER", 2]]),
    );
    anilist.results = [3];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "cross" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([2]);
  });

  it("un OAV relié par spin-off ne rejoint pas la série (RG-13)", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Main Show", 2015, [["SPIN_OFF", 2]]),
      media(2, "OVA", "Main Show Chibi", 2016, [["SPIN_OFF", 1]]),
    );
    anilist.results = [2];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "main show" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([2]);
  });

  it("exclut les fiches adulte (H2)", async () => {
    const anilist = aotFixture();
    anilist.results = [6000, 20590];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([20590]);
  });
});

describe("recherche par nom (RG-07, RG-08, RG-10)", () => {
  it("ne garde que les titres qui contiennent le texte, sans tenir compte de la casse", async () => {
    const anilist = aotFixture();
    anilist.results = [5000, 20590];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "SHINGEKI NO" });
    expect(res.body.items.map((i: { id: number }) => i.id)).toEqual([20590]);
  });

  it.each([
    ["anglais", "attack on"],
    ["natif", "進撃"],
    ["romaji", "no kyojin"],
  ])("cherche dans le titre %s", async (_langue, q) => {
    const anilist = aotFixture();
    anilist.results = [16498];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q });
    expect(res.body.items).toHaveLength(1);
  });

  it("ne tient pas compte des accents (RG-08 V1.6)", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "Pokémon", 1997),
      media(2, "TV", "Pokemon Horizons", 2023),
    );
    anilist.results = [1, 2];
    const a = await loggedIn(anilist);
    expect((await a.get("/api/search").query({ q: "pokemon" })).body.items).toHaveLength(2);
    expect((await a.get("/api/search").query({ q: "POKÉMON" })).body.items).toHaveLength(2);
  });

  it("distingue les kanas avec et sans dakuten (が n'est pas un accent)", async () => {
    const anilist = new FakeAniList().add(
      media(1, "TV", "x", 2000, [], { title: { romaji: "Gakkou", english: null, native: "がっこう" } }),
    );
    anilist.results = [1];
    const a = await loggedIn(anilist);
    expect((await a.get("/api/search").query({ q: "かっこう" })).body.items).toHaveLength(0);
    expect((await a.get("/api/search").query({ q: "がっこう" })).body.items).toHaveLength(1);
  });

  it.each([["a"], [" a "], [""]])("refuse moins de 2 caractères : « %s »", async (q) => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/search").query({ q });
    expect(res.status).toBe(400);
  });

  it("accepte 2 caractères", async () => {
    const anilist = aotFixture();
    anilist.results = [16498];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "no" });
    expect(res.status).toBe(200);
    expect(res.body.fields).toBeUndefined();
    expect(res.body.items).toHaveLength(1);
  });

  it("affiche le titre romaji quand il n'y a pas de titre anglais, et l'année de début", async () => {
    const anilist = aotFixture();
    anilist.results = [20590];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "bahamut" });
    expect(res.body.items[0]).toMatchObject({ title: "Shingeki no Bahamut: GENESIS", startYear: 2014, kind: "series" });
  });

  it("renvoie une liste vide sans résultat", async () => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/search").query({ q: "introuvable" });
    expect(res.body).toEqual({ items: [], page: 1, hasNextPage: false });
  });

  it("demande la recherche par pertinence à AniList", async () => {
    const anilist = aotFixture();
    const a = await loggedIn(anilist);
    await a.get("/api/search").query({ q: "shingeki" });
    expect(anilist.lastSearch).toEqual({ search: "shingeki", sort: "SEARCH_MATCH" });
  });
});

describe("filtre année (H6)", () => {
  it("retient une série dont une saison a démarré cette année-là", async () => {
    const anilist = aotFixture();
    anilist.results = [16498];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki", year: "2017" });
    expect(res.body.items).toEqual([expect.objectContaining({ id: 16498, startYear: 2013 })]);
  });

  it("ne retient pas une série dont seul un OAV a démarré cette année-là", async () => {
    const anilist = aotFixture();
    anilist.results = [20811];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki", year: "2014" });
    expect(res.body.items).toEqual([]);
  });

  it("retient un film de l'année", async () => {
    const anilist = aotFixture();
    anilist.results = [19000];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "movie", year: "2014" });
    expect(res.body.items).toEqual([expect.objectContaining({ kind: "film", id: 19000 })]);
  });

  it.each([["13"], ["20a3"], ["1899"], ["9999"]])("refuse l'année « %s »", async (year) => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/search").query({ q: "shingeki", year });
    expect(res.status).toBe(400);
    expect(res.body.fields.year).toBe("Année invalide.");
  });
});

describe("recherche par genre (RG-07, H7)", () => {
  it("passe le genre et l'année à AniList, triés par popularité", async () => {
    const anilist = aotFixture();
    anilist.results = [16498];
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ genre: "Action", year: "2013" });
    expect(res.status).toBe(200);
    expect(anilist.lastSearch).toEqual({ genre: "Action", year: 2013, sort: "POPULARITY_DESC" });
  });

  it("refuse un genre hors de la liste", async () => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/search").query({ genre: "Hentai" });
    expect(res.status).toBe(400);
    expect(res.body.fields.genre).toBe("Genre inconnu.");
  });

  it.each([[{}], [{ q: "shingeki", genre: "Action" }]])("exige soit un nom, soit un genre : %j", async (query) => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/search").query(query);
    expect(res.status).toBe(400);
  });

  it("liste les genres en français, sans Hentai", async () => {
    const a = await loggedIn(aotFixture());
    const res = await a.get("/api/genres");
    expect(res.body.genres).toHaveLength(18);
    expect(res.body.genres).toContainEqual({ value: "Slice of Life", label: "Tranche de vie" });
    expect(res.body.genres.map((g: { value: string }) => g.value)).not.toContain("Hentai");
  });
});

describe("pagination (RG-11)", () => {
  function films(n: number) {
    const anilist = new FakeAniList();
    for (let i = 1; i <= n; i++) anilist.add(media(i, "MOVIE", `Film ${i}`, 2000));
    anilist.results = Array.from({ length: n }, (_, i) => i + 1);
    return anilist;
  }

  it("20 résultats par page, sur plusieurs pages AniList", async () => {
    const a = await loggedIn(films(65));
    const p1 = await a.get("/api/search").query({ q: "film" });
    expect(p1.body.items).toHaveLength(20);
    expect(p1.body.hasNextPage).toBe(true);
    const p4 = await a.get("/api/search").query({ q: "film", page: "4" });
    expect(p4.body.items.map((i: { id: number }) => i.id)).toEqual([61, 62, 63, 64, 65]);
    expect(p4.body.hasNextPage).toBe(false);
  });

  it("pas de page suivante quand il y a exactement 20 résultats", async () => {
    const a = await loggedIn(films(20));
    const res = await a.get("/api/search").query({ q: "film" });
    expect(res.body.items).toHaveLength(20);
    expect(res.body.hasNextPage).toBe(false);
  });

  it("une série vue sur deux pages AniList n'apparaît qu'une fois", async () => {
    const anilist = aotFixture();
    for (let i = 1; i <= 49; i++) anilist.add(media(1000 + i, "MOVIE", `Shingeki film ${i}`, 2000));
    anilist.results = [16498, ...Array.from({ length: 49 }, (_, i) => 1001 + i), 20958];
    const a = await loggedIn(anilist);
    const p3 = await a.get("/api/search").query({ q: "shingeki", page: "3" });
    expect(p3.body.items.map((i: { id: number }) => i.id)).toEqual([1040, 1041, 1042, 1043, 1044, 1045, 1046, 1047, 1048, 1049]);
    expect(p3.body.hasNextPage).toBe(false);
  });
});

describe("cache AniList (H3) et indisponibilité (ENF-05)", () => {
  it("une recherche déjà faite depuis moins de 24 h n'interroge pas AniList", async () => {
    const anilist = aotFixture();
    anilist.results = [104578];
    const a = await loggedIn(anilist);
    await a.get("/api/search").query({ q: "shingeki" });
    const calls = { ...anilist.calls };
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(anilist.calls).toEqual(calls);
    expect(res.body.items[0].id).toBe(16498);
  });

  it("rafraîchit les données de plus de 24 h", async () => {
    const anilist = aotFixture();
    anilist.results = [16498];
    let now = new Date("2026-12-27T10:00:00Z");
    const a = await loggedIn(anilist, () => now);
    await a.get("/api/search").query({ q: "shingeki" });
    const before = anilist.calls.search;
    now = new Date("2026-12-28T09:59:00Z"); // 23 h 59 plus tard
    await a.get("/api/search").query({ q: "shingeki" });
    expect(anilist.calls.search).toBe(before);
    now = new Date("2026-12-28T10:00:01Z"); // plus de 24 h
    await a.get("/api/search").query({ q: "shingeki" });
    expect(anilist.calls.search).toBe(before + 1);
  });

  it("AniList en panne : sert les données en cache, même de plus de 24 h", async () => {
    const anilist = aotFixture();
    anilist.results = [104578];
    let now = new Date("2026-12-27T10:00:00Z");
    const a = await loggedIn(anilist, () => now);
    await a.get("/api/search").query({ q: "shingeki" });
    anilist.down = true;
    now = new Date("2026-12-30T10:00:00Z");
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(res.status).toBe(200);
    expect(res.body.items[0].id).toBe(16498);
  });

  it("AniList en panne et rien en cache : message d'indisponibilité", async () => {
    const anilist = aotFixture();
    anilist.down = true;
    const a = await loggedIn(anilist);
    const res = await a.get("/api/search").query({ q: "shingeki" });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: "Catalogue momentanément indisponible, réessayez dans une minute" });
    // les données de l'utilisateur restent consultables
    expect((await a.get("/api/auth/me")).status).toBe(200);
  });
});

describe("accès (RG-04)", () => {
  it.each([["/api/search?q=shingeki"], ["/api/genres"]])("%s exige d'être connecté", async (url) => {
    const res = await agent().get(url);
    expect(res.status).toBe(401);
  });
});
