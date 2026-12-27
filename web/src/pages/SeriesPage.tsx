import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { yearLabel } from "../catalogLabels";
import { PartList, SeriesStatusPanel, type Part, type SeriesState } from "../components/SeriesTracking";
import { DetailHeader } from "../components/DetailHeader";
import { useDetail } from "../components/useDetail";
import { NotFoundPage } from "./NotFoundPage";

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
  my: SeriesState;
}

/** Fiche série (RG-12 à RG-15), suivi des épisodes et statut (RG-17 à RG-25). */
export function SeriesPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const detail = useDetail<SeriesDetail>(`/series/${encodeURIComponent(id)}`);
  // Données de l'utilisateur, mises à jour par chaque action (cocher, statut...).
  const [my, setMy] = useState<SeriesState | null>(null);
  useEffect(() => {
    setMy(detail.state === "ok" ? detail.data.my : null);
  }, [detail]);

  // Adresse d'une saison ou d'un OAV : on affiche l'adresse de la série (sa première saison).
  useEffect(() => {
    if (detail.state === "ok" && String(detail.data.id) !== id) navigate(`/serie/${detail.data.id}`, { replace: true });
  }, [detail, id, navigate]);

  if (detail.state === "loading") return <p className="muted" role="status">Chargement…</p>;
  if (detail.state === "notFound") return <NotFoundPage />;
  if (detail.state === "error") return <p className="form-error" role="alert">{detail.message}</p>;

  const s = detail.data;
  const state = my ?? s.my;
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
        status={<SeriesStatusPanel seriesId={s.id} title={s.title} state={state} onChange={setMy} />}
        synopsis={s.synopsis}
      />

      <PartList title="Saisons" parts={s.seasons} seriesId={s.id} state={state} onChange={setMy} openFirst />
      <PartList title="OAV et spéciaux" parts={s.extras} seriesId={s.id} state={state} onChange={setMy} openFirst={s.seasons.length === 0} />
      <LinkList title="Films" links={s.films} to={(l) => `/film/${l.id}`} />
      <LinkList title="Spin-offs" links={s.spinOffs} to={(l) => `/serie/${l.id}`} />
    </article>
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
