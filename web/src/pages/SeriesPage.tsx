import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { episodesLabel, FORMAT_LABELS, STATUS_LABELS, yearLabel } from "../catalogLabels";
import { DetailHeader } from "../components/DetailHeader";
import { useDetail } from "../components/useDetail";
import { NotFoundPage } from "./NotFoundPage";

interface Part {
  id: number;
  title: string;
  format: string | null;
  status: string | null;
  startYear: number | null;
  episodes: number | null;
}

interface CatalogLink {
  id: number;
  title: string;
  startYear: number | null;
}

interface SeriesDetail {
  id: number;
  title: string;
  image: string | null;
  synopsis: string | null;
  genres: string[];
  seasons: Part[];
  extras: Part[];
  films: CatalogLink[];
  spinOffs: CatalogLink[];
}

/** Fiche série (RG-12 à RG-15). */
export function SeriesPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const detail = useDetail<SeriesDetail>(`/series/${encodeURIComponent(id)}`);

  // Adresse d'une saison ou d'un OAV : on affiche l'adresse de la série (sa première saison).
  useEffect(() => {
    if (detail.state === "ok" && String(detail.data.id) !== id) navigate(`/serie/${detail.data.id}`, { replace: true });
  }, [detail, id, navigate]);

  if (detail.state === "loading") return <p className="muted" role="status">Chargement…</p>;
  if (detail.state === "notFound") return <NotFoundPage />;
  if (detail.state === "error") return <p className="form-error" role="alert">{detail.message}</p>;

  const s = detail.data;
  const firstYear = s.seasons[0]?.startYear ?? s.extras[0]?.startYear ?? null;
  return (
    <article className="detail">
      <DetailHeader
        title={s.title}
        image={s.image}
        genres={s.genres}
        facts={
          <>
            <span className="badge badge-series">Série</span> {yearLabel(firstYear)}
          </>
        }
        status="Pas dans ma liste"
        synopsis={s.synopsis}
      />

      <PartList title="Saisons" parts={s.seasons} />
      <PartList title="OAV et spéciaux" parts={s.extras} />
      <LinkList title="Films" links={s.films} to={(l) => `/film/${l.id}`} />
      <LinkList title="Spin-offs" links={s.spinOffs} to={(l) => `/serie/${l.id}`} />
    </article>
  );
}

/** RG-14 : saisons, puis OAV et spéciaux, par ordre de diffusion. */
function PartList({ title, parts }: { title: string; parts: Part[] }) {
  if (parts.length === 0) return null;
  return (
    <section className="detail-section">
      <h2>{title}</h2>
      <ol className="parts">
        {parts.map((p) => (
          <li key={p.id} className="part">
            <span className="part-title">{p.title}</span>
            <span className="part-meta">
              {p.format && FORMAT_LABELS[p.format]} · {yearLabel(p.startYear)} · {episodesLabel(p.episodes)}
              {p.status && STATUS_LABELS[p.status] && <span className="part-status"> · {STATUS_LABELS[p.status]}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function LinkList({ title, links, to }: { title: string; links: CatalogLink[]; to: (l: CatalogLink) => string }) {
  if (links.length === 0) return null;
  return (
    <section className="detail-section">
      <h2>{title}</h2>
      <ul className="links">
        {links.map((l) => (
          <li key={l.id}>
            <Link to={to(l)}>{l.title}</Link> <span className="muted">({yearLabel(l.startYear)})</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
