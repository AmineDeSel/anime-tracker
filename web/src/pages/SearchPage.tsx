import { useEffect, useId, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { api, ApiError } from "../api";
import { statusLabel, type FilmStatus, type SeriesStatus } from "../catalogLabels";

interface SearchItem {
  kind: "series" | "film";
  id: number;
  title: string;
  image: string | null;
  startYear: number | null;
  /** RG-30 : statut dans ma liste, null si l'élément n'y est pas. */
  myStatus: SeriesStatus | FilmStatus | null;
}

interface SearchResult {
  items: SearchItem[];
  page: number;
  hasNextPage: boolean;
}

interface Genre {
  value: string;
  label: string;
}

type Mode = "name" | "genre";

const MIN_CHARS = "Saisissez au moins 2 caractères.";

/**
 * Recherche par nom ou par genre, avec filtre année (RG-07 à RG-11).
 * Les critères sont dans l'adresse (?q=...&annee=...&page=...) : le bouton « retour » du
 * navigateur et le rechargement de la page conservent la recherche.
 */
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const genre = params.get("genre") ?? "";
  const year = params.get("annee") ?? "";
  const page = Number(params.get("page") ?? "1") || 1;

  const [mode, setMode] = useState<Mode>(genre ? "genre" : "name");
  const [text, setText] = useState(q);
  const [genreInput, setGenreInput] = useState(genre);
  const [yearInput, setYearInput] = useState(year);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<{ genres: Genre[] }>("/genres")
      .then((data) => setGenres(data.genres))
      .catch(() => setGenres([]));
  }, []);

  // Lance la recherche chaque fois que les critères de l'adresse changent.
  useEffect(() => {
    setMode(genre ? "genre" : "name");
    setText(q);
    setGenreInput(genre);
    setYearInput(year);
    if (!q && !genre) {
      setResult(null);
      return;
    }
    const query = new URLSearchParams();
    if (genre) query.set("genre", genre);
    else query.set("q", q);
    if (year) query.set("year", year);
    if (page > 1) query.set("page", String(page));

    let cancelled = false;
    setLoading(true);
    setError(null);
    setFieldErrors({});
    api<SearchResult>(`/search?${query}`)
      .then((data) => !cancelled && setResult(data))
      .catch((err) => {
        if (cancelled) return;
        setResult(null);
        if (err instanceof ApiError && Object.keys(err.fields).length > 0) setFieldErrors(err.fields);
        else setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [q, genre, year, page]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams();
    if (mode === "name") {
      if ([...text.trim()].length < 2) {
        setFieldErrors({ q: MIN_CHARS });
        return;
      }
      next.set("q", text.trim());
    } else {
      if (!genreInput) {
        setFieldErrors({ genre: "Choisissez un genre." });
        return;
      }
      next.set("genre", genreInput);
    }
    if (yearInput.trim()) next.set("annee", yearInput.trim());
    setParams(next);
  }

  function goToPage(n: number) {
    const next = new URLSearchParams(params);
    if (n > 1) next.set("page", String(n));
    else next.delete("page");
    setParams(next);
    window.scrollTo({ top: 0 });
  }

  return (
    <section>
      <h1>Recherche</h1>
      <form className="search-form" onSubmit={onSubmit} noValidate>
        <fieldset className="search-mode">
          <legend>Rechercher</legend>
          <label>
            <input type="radio" name="mode" value="name" checked={mode === "name"} onChange={() => setMode("name")} />
            par nom
          </label>
          <label>
            <input type="radio" name="mode" value="genre" checked={mode === "genre"} onChange={() => setMode("genre")} />
            par genre
          </label>
        </fieldset>

        <div className="search-fields">
          {mode === "name" ? (
            <div className="field search-main">
              <label htmlFor="search-q">Nom de l'anime</label>
              <input
                id="search-q"
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={fieldErrors.q ? true : undefined}
                aria-describedby={fieldErrors.q ? "search-q-error" : undefined}
                maxLength={100}
              />
              {fieldErrors.q && (
                <p id="search-q-error" className="field-error">
                  {fieldErrors.q}
                </p>
              )}
            </div>
          ) : (
            <div className="field search-main">
              <label htmlFor="search-genre">Genre</label>
              <select
                id="search-genre"
                value={genreInput}
                onChange={(e) => setGenreInput(e.target.value)}
                aria-invalid={fieldErrors.genre ? true : undefined}
                aria-describedby={fieldErrors.genre ? "search-genre-error" : undefined}
              >
                <option value="">Choisir un genre</option>
                {genres.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
              {fieldErrors.genre && (
                <p id="search-genre-error" className="field-error">
                  {fieldErrors.genre}
                </p>
              )}
            </div>
          )}

          <div className="field search-year">
            <label htmlFor="search-year">Année (facultatif)</label>
            <input
              id="search-year"
              inputMode="numeric"
              placeholder="ex. 2013"
              value={yearInput}
              onChange={(e) => setYearInput(e.target.value)}
              aria-invalid={fieldErrors.year ? true : undefined}
              aria-describedby={fieldErrors.year ? "search-year-error" : undefined}
              maxLength={4}
            />
            {fieldErrors.year && (
              <p id="search-year-error" className="field-error">
                {fieldErrors.year}
              </p>
            )}
          </div>

          <button type="submit" className="button search-submit">
            Rechercher
          </button>
        </div>
      </form>

      {fieldErrors.form && <p className="form-error">{fieldErrors.form}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {loading && <p className="muted" role="status">Recherche en cours…</p>}

      {!loading && result && (
        <>
          {result.items.length === 0 ? (
            <p role="status">Aucun résultat</p>
          ) : (
            <ul className="results" aria-label="Résultats">
              {result.items.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <ResultCard item={item} />
                </li>
              ))}
            </ul>
          )}
          {(result.page > 1 || result.hasNextPage) && (
            <nav className="pagination" aria-label="Pages de résultats">
              <button type="button" className="button button-secondary" disabled={result.page <= 1} onClick={() => goToPage(result.page - 1)}>
                Page précédente
              </button>
              <span>Page {result.page}</span>
              <button type="button" className="button button-secondary" disabled={!result.hasNextPage} onClick={() => goToPage(result.page + 1)}>
                Page suivante
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

/** RG-10 : titre, image, type (série ou film) et année de début ; RG-30 : ajout en wishlist. */
function ResultCard({ item }: { item: SearchItem }) {
  const href = item.kind === "series" ? `/serie/${item.id}` : `/film/${item.id}`;
  const titleId = useId();
  const [status, setStatus] = useState(item.myStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addToWishlist() {
    setBusy(true);
    setError(null);
    try {
      const path = item.kind === "series" ? `/series/${item.id}/status` : `/films/${item.id}/status`;
      await api(path, { method: "PUT", body: { status: "wishlist" } });
      setStatus("wishlist");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="result-card">
      <Link to={href} className="result-link">
        {item.image ? (
          <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" width={230} height={325} />
        ) : (
          <div className="result-noimage" aria-hidden="true" />
        )}
        <span className="result-title" id={titleId}>
          {item.title}
        </span>
        <span className="result-meta">
          <span className={`badge badge-${item.kind}`}>{item.kind === "series" ? "Série" : "Film"}</span>
          <span>{item.startYear ?? "Année inconnue"}</span>
        </span>
      </Link>
      <div className="result-actions" aria-live="polite">
        {status ? (
          <span className="result-status" data-testid="result-status">
            Dans ma liste : {statusLabel(item.kind, status)}
          </span>
        ) : (
          <button type="button" className="button button-secondary button-small" disabled={busy} onClick={addToWishlist} aria-describedby={titleId}>
            Ajouter à ma wishlist
          </button>
        )}
        {error && (
          <p className="form-error form-error-small" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
