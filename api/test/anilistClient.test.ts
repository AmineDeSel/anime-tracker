import { describe, expect, it, vi } from "vitest";
import { HttpAniListApi, plainText } from "../src/anilist/client.js";
import { CatalogUnavailableError } from "../src/anilist/types.js";

const raw = {
  id: 1,
  format: "TV",
  status: "FINISHED",
  isAdult: false,
  episodes: 25,
  duration: 24,
  genres: ["Action"],
  description: "Ligne 1<br><br>Ligne <i>2</i> &amp; fin",
  title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: "進撃の巨人" },
  coverImage: { large: "https://img/1.jpg" },
  startDate: { year: 2013, month: 4, day: null },
  nextAiringEpisode: null,
  tags: [{ name: "Military", rank: 90, isMediaSpoiler: false, isGeneralSpoiler: true }],
  relations: {
    edges: [
      { relationType: "SEQUEL", node: { id: 2, type: "ANIME", format: "TV", isAdult: false } },
      { relationType: "ADAPTATION", node: { id: 3, type: "MANGA", format: "MANGA", isAdult: false } },
    ],
  },
};

function response(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

describe("client AniList", () => {
  it("normalise une fiche : date partielle, synopsis en texte, relations vers des animes seulement", async () => {
    const fetchFn = vi.fn(async () => response(200, { data: { Page: { media: [raw] } } }));
    const api = new HttpAniListApi({ fetchFn });
    const [m] = await api.byIds([1]);
    expect(m).toMatchObject({
      startDate: 20130400,
      startYear: 2013,
      description: "Ligne 1\n\nLigne 2 & fin",
      coverImage: "https://img/1.jpg",
      tags: [{ name: "Military", rank: 90, isSpoiler: true }],
      relations: [{ type: "SEQUEL", id: 2, format: "TV", isAdult: false }],
    });
  });

  it("ne fait pas de requête pendant la pause imposée par un 429", async () => {
    let now = 1_000_000;
    const fetchFn = vi.fn(async () => response(429, { errors: [] }, { "Retry-After": "60" }));
    const api = new HttpAniListApi({ fetchFn, now: () => now });
    await expect(api.byIds([1])).rejects.toBeInstanceOf(CatalogUnavailableError);
    now += 59_000;
    await expect(api.byIds([1])).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    now += 2_000;
    fetchFn.mockImplementationOnce(async () => response(200, { data: { Page: { media: [] } } }));
    await expect(api.byIds([1])).resolves.toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("s'arrête quand AniList annonce un quota épuisé, jusqu'à la réinitialisation", async () => {
    let now = 1_000_000;
    const fetchFn = vi.fn(async () =>
      response(200, { data: { Page: { media: [] } } }, { "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "1030" }),
    );
    const api = new HttpAniListApi({ fetchFn, now: () => now });
    await api.byIds([1]);
    await expect(api.byIds([1])).rejects.toBeInstanceOf(CatalogUnavailableError);
    now = 1_030_001;
    await api.byIds([1]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["erreur réseau", async () => Promise.reject(new TypeError("fetch failed"))],
    ["erreur 500", async () => response(500, { errors: [{ message: "boom" }] })],
    ["réponse non JSON", async () => new Response("<html>", { status: 200 })],
  ])("traduit une %s en indisponibilité", async (_cas, impl) => {
    const api = new HttpAniListApi({ fetchFn: vi.fn(impl) as unknown as typeof fetch });
    await expect(api.byIds([1])).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it("découpe les grandes listes d'identifiants par lots de 50", async () => {
    const fetchFn = vi.fn(async () => response(200, { data: { Page: { media: [] } } }));
    const api = new HttpAniListApi({ fetchFn });
    await api.byIds(Array.from({ length: 120 }, (_, i) => i));
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("plainText garde le texte et supprime le HTML", () => {
    expect(plainText("<b>Hé</b> &quot;ok&quot; &#039;oui&#039;")).toBe("Hé \"ok\" 'oui'");
    expect(plainText(null)).toBeNull();
    expect(plainText("<br>")).toBeNull();
    expect(plainText("Un<br> \n<br>\n<br>Deux")).toBe("Un\n\nDeux");
    expect(plainText("Un<br>\n\r\n<br>Deux")).toBe("Un\n\nDeux");
  });
});
