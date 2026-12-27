import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, ApiError } from "../api";
import { LIST_FILTERS, statusLabel, yearLabel, type FilmStatus, type SeriesStatus } from "../catalogLabels";

type ListItem = {
  id: number;
  title: string;
  image: string | null;
  startYear: number | null;
  updatedAt: string;
} & (
  | { kind: "series"; status: SeriesStatus; progress: { watched: number; total: number } }
  | { kind: "film"; status: FilmStatus }
);

type Loaded = { key: string; items: ListItem[] } | { key: string; error: string };

/**
 * Ma liste (RG-27 à RG-29) et la wishlist (RG-31 : ma liste filtrée sur « wishlist »).
 * Le filtre est dans l'adresse (?statut=wishlist) : il survit au rechargement et au retour arrière.
 */
export function MyListPage() {
  const [params] = useSearchParams();
  // Un filtre inconnu dans l'adresse est ignoré : la liste entière est affichée.
  const filter = LIST_FILTERS.find((f) => f.slug === (params.get("statut") ?? "")) ?? LIST_FILTERS[0];
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let cancelled = false;
    const query = filter.api ? `?status=${filter.api}` : "";
    api<{ items: ListItem[] }>(`/my-list${query}`)
      .then((res) => !cancelled && setLoaded({ key: filter.slug, items: res.items }))
      .catch((err) => {
        if (!cancelled) setLoaded({ key: filter.slug, error: err instanceof ApiError ? err.message : "Une erreur est survenue." });
      });
    return () => {
      cancelled = true;
    };
  }, [filter.api, filter.slug]);

  const current = loaded?.key === filter.slug ? loaded : null;

  return (
    <section>
      <h1>{filter.slug === "wishlist" ? "Ma wishlist" : "Ma liste"}</h1>
      <nav className="list-filters" aria-label="Filtrer par statut">
        {LIST_FILTERS.map((f) => (
          <Link
            key={f.slug}
            to={f.slug ? `/ma-liste?statut=${f.slug}` : "/ma-liste"}
            className="filter-chip"
            aria-current={f.slug === filter.slug ? "page" : undefined}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <div aria-live="polite">
        {!current ? (
          <p className="muted">Chargement…</p>
        ) : "error" in current ? (
          <p className="form-error" role="alert">
            {current.error}
          </p>
        ) : current.items.length === 0 ? (
          <div className="list-empty">
            <p>Aucun élément</p>
            {!filter.api && (
              <p>
                <Link to="/recherche">Rechercher un anime</Link> pour l'ajouter à votre liste.
              </p>
            )}
          </div>
        ) : (
          <>
            <p className="muted">{current.items.length === 1 ? "1 élément" : `${current.items.length} éléments`}</p>
            <ul className="my-list" data-testid="my-list">
              {current.items.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <ListRow item={item} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function ListRow({ item }: { item: ListItem }) {
  const href = item.kind === "series" ? `/serie/${item.id}` : `/film/${item.id}`;
  return (
    <article className="list-row">
      {item.image ? (
        <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" width={64} height={90} />
      ) : (
        <div className="list-noimage" aria-hidden="true" />
      )}
      <div className="list-body">
        <Link to={href} className="list-title">
          {item.title}
        </Link>
        <span className="result-meta">
          <span className={`badge badge-${item.kind}`}>{item.kind === "series" ? "Série" : "Film"}</span>
          <span>{yearLabel(item.startYear)}</span>
        </span>
        <span className="list-status">
          <span className={`status-tag status-${item.status}`}>{statusLabel(item.kind, item.status)}</span>
          {item.kind === "series" && (
            // RG-28
            <span className="list-progress">
              {item.progress.watched} / {item.progress.total} épisodes vus
            </span>
          )}
        </span>
      </div>
    </article>
  );
}
