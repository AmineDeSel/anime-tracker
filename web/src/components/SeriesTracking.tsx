import { useState } from "react";
import { api, ApiError } from "../api";
import { episodesLabel, FORMAT_LABELS, NOT_IN_LIST, SERIES_STATUS_LABELS, STATUS_LABELS, yearLabel, type SeriesStatus } from "../catalogLabels";

export interface Part {
  id: number;
  title: string;
  format: string | null;
  status: string | null;
  startYear: number | null;
  episodes: number | null;
  shownEpisodes: number;
  releasedEpisodes: number;
  /** RG-28 : y de la progression (le prochain épisode annoncé n'est pas compté). */
  countedEpisodes: number;
}

export interface SeriesState {
  status: SeriesStatus | null;
  watched: Record<string, number[]>;
}

/** Statut de la série et actions manuelles : wishlist (RG-30), arrêt (RG-24), retrait (RG-25). */
export function SeriesStatusPanel({
  seriesId,
  title,
  state,
  onChange,
}: {
  seriesId: number;
  title: string;
  state: SeriesState;
  onChange: (s: SeriesState) => void;
}) {
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(call: () => Promise<SeriesState>) {
    setPending(true);
    setError(null);
    try {
      onChange(await call());
      setConfirming(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  const setStatus = (status: "wishlist" | "dropped") =>
    run(() => api<SeriesState>(`/series/${seriesId}/status`, { method: "PUT", body: { status } }));

  return (
    <div className="status-panel">
      <p className="status-line">
        <span className="muted">Mon statut :</span>{" "}
        <strong data-testid="series-status">{state.status ? SERIES_STATUS_LABELS[state.status] : NOT_IN_LIST}</strong>
      </p>
      <div className="actions">
        {state.status === null && (
          <button type="button" className="button" disabled={pending} onClick={() => setStatus("wishlist")}>
            Ajouter à ma wishlist
          </button>
        )}
        {state.status === "watching" && (
          <button type="button" className="button button-secondary" disabled={pending} onClick={() => setStatus("dropped")}>
            Arrêter la série
          </button>
        )}
        {state.status !== null && !confirming && (
          <button type="button" className="button button-danger" disabled={pending} onClick={() => setConfirming(true)}>
            Retirer de ma liste
          </button>
        )}
      </div>
      {confirming && (
        <div className="confirm" role="alertdialog" aria-labelledby="confirm-text">
          <p id="confirm-text">
            Retirer « {title} » de ma liste ? Son statut et ses épisodes cochés seront supprimés.
          </p>
          <div className="actions">
            <button
              type="button"
              className="button button-danger"
              disabled={pending}
              onClick={() => run(() => api<SeriesState>(`/series/${seriesId}`, { method: "DELETE" }))}
            >
              Retirer
            </button>
            <button type="button" className="button button-secondary" disabled={pending} onClick={() => setConfirming(false)}>
              Annuler
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Saisons, puis OAV et spéciaux (RG-14), avec leurs épisodes à cocher (RG-17 à RG-19).
 * Les épisodes pas encore sortis sont affichés, désactivés.
 */
export function PartList({
  title,
  parts,
  seriesId,
  state,
  onChange,
  openFirst = false,
}: {
  title: string;
  parts: Part[];
  seriesId: number;
  state: SeriesState;
  onChange: (s: SeriesState) => void;
  openFirst?: boolean;
}) {
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  if (parts.length === 0) return null;

  async function toggle(part: Part, episode: number, checked: boolean) {
    const key = `${part.id}-${episode}`;
    setPending((p) => new Set(p).add(key));
    setError(null);
    // Affichage immédiat de la case ; l'état renvoyé par l'API (statut compris) le remplace ensuite.
    const before = state;
    const eps = new Set(state.watched[part.id] ?? []);
    if (checked) eps.add(episode);
    else eps.delete(episode);
    onChange({ ...state, watched: { ...state.watched, [part.id]: [...eps] } });
    try {
      const next = await api<SeriesState>(`/series/${seriesId}/episodes/${part.id}/${episode}`, {
        method: checked ? "PUT" : "DELETE",
      });
      onChange(next);
    } catch (err) {
      onChange(before); // refusé : la case revient à son état précédent
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setPending((p) => {
        const copy = new Set(p);
        copy.delete(key);
        return copy;
      });
    }
  }

  return (
    <section className="detail-section">
      <h2>{title}</h2>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <ol className="parts">
        {parts.map((p, index) => {
          const watched = new Set(state.watched[p.id] ?? []);
          const seen = [...watched].filter((e) => e <= p.countedEpisodes).length;
          return (
            <li key={p.id} className="part">
              <details open={openFirst && index === 0}>
                <summary>
                  <span className="part-title">{p.title}</span>
                  <span className="part-meta">
                    {p.format && FORMAT_LABELS[p.format]} · {yearLabel(p.startYear)} · {episodesLabel(p.episodes)}
                    {p.status && STATUS_LABELS[p.status] && <span className="part-status"> · {STATUS_LABELS[p.status]}</span>}
                  </span>
                  {p.shownEpisodes > 0 && (
                    <span className="part-progress">
                      {seen} / {p.countedEpisodes} vus
                    </span>
                  )}
                </summary>
                {p.shownEpisodes === 0 ? (
                  <p className="muted">Aucun épisode à afficher pour l'instant.</p>
                ) : (
                  <ul className="episodes" aria-label={`Épisodes de ${p.title}`}>
                    {Array.from({ length: p.shownEpisodes }, (_, i) => i + 1).map((ep) => {
                      const released = ep <= p.releasedEpisodes;
                      return (
                        <li key={ep}>
                          <label className={`episode${released ? "" : " episode-unreleased"}`} title={released ? undefined : "Pas encore sorti"}>
                            <input
                              type="checkbox"
                              checked={watched.has(ep)}
                              disabled={!released || pending.has(`${p.id}-${ep}`)}
                              onChange={(e) => toggle(p, ep, e.target.checked)}
                              aria-label={`Épisode ${ep}${released ? "" : " (pas encore sorti)"}`}
                            />
                            <span aria-hidden="true">{ep}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
