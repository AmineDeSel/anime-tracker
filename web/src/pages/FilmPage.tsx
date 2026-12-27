import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { api, ApiError } from "../api";
import { durationLabel, FILM_STATUS_LABELS, NOT_IN_LIST, yearLabel, type FilmStatus } from "../catalogLabels";
import { DetailHeader } from "../components/DetailHeader";
import { useDetail } from "../components/useDetail";
import { NotFoundPage } from "./NotFoundPage";
import { LinkList } from "./SeriesPage";

interface FilmDetail {
  id: number;
  title: string;
  image: string | null;
  synopsis: string | null;
  genres: string[];
  duration: number | null;
  startYear: number | null;
  series: { id: number; title: string; startYear: number | null }[];
  my: { status: FilmStatus | null };
}

/** Fiche film (RG-16). */
export function FilmPage() {
  const { id = "" } = useParams();
  const detail = useDetail<FilmDetail>(`/films/${encodeURIComponent(id)}`);
  const [status, setStatus] = useState<FilmStatus | null | undefined>(undefined);
  useEffect(() => {
    setStatus(detail.state === "ok" ? detail.data.my.status : undefined);
  }, [detail]);

  if (detail.state === "loading") return <p className="muted" role="status">Chargement…</p>;
  if (detail.state === "notFound") return <NotFoundPage />;
  if (detail.state === "error") return <p className="form-error" role="alert">{detail.message}</p>;

  const f = detail.data;
  const current = status === undefined ? f.my.status : status;
  return (
    <article className="detail">
      <DetailHeader
        title={f.title}
        image={f.image}
        genres={f.genres}
        facts={
          <>
            <span className="badge badge-film">Film</span> {yearLabel(f.startYear)} · {durationLabel(f.duration)}
          </>
        }
        status={<FilmStatusPanel filmId={f.id} status={current} onChange={setStatus} />}
        synopsis={f.synopsis}
      />
      <LinkList title="Séries reliées" links={f.series} to={(l) => `/serie/${l.id}`} />
    </article>
  );
}

const CHOICES: { value: FilmStatus | null; label: string }[] = [
  { value: "wishlist", label: FILM_STATUS_LABELS.wishlist },
  { value: "seen", label: FILM_STATUS_LABELS.seen },
  { value: null, label: NOT_IN_LIST },
];

/** RG-26 : wishlist, vu ou hors liste, au choix de l'utilisateur. */
function FilmStatusPanel({
  filmId,
  status,
  onChange,
}: {
  filmId: number;
  status: FilmStatus | null;
  onChange: (s: FilmStatus | null) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(value: FilmStatus | null) {
    setPending(true);
    setError(null);
    // Affichage immédiat du choix ; la réponse de l'API le confirme, ou l'annule en cas de refus.
    const before = status;
    onChange(value);
    try {
      const res = await api<{ status: FilmStatus | null }>(`/films/${filmId}/status`, { method: "PUT", body: { status: value } });
      onChange(res.status);
    } catch (err) {
      onChange(before);
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="status-panel">
      <p className="status-line">
        <span className="muted">Mon statut :</span>{" "}
        <strong data-testid="film-status">{status ? FILM_STATUS_LABELS[status] : NOT_IN_LIST}</strong>
      </p>
      <fieldset className="segmented" disabled={pending}>
        <legend className="visually-hidden">Changer mon statut</legend>
        {CHOICES.map((c) => (
          <label key={String(c.value)} className={status === c.value ? "selected" : undefined}>
            <input type="radio" name="film-status" checked={status === c.value} onChange={() => choose(c.value)} />
            {c.label}
          </label>
        ))}
      </fieldset>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
