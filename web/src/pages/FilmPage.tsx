import { useParams } from "react-router";
import { durationLabel, yearLabel } from "../catalogLabels";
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
}

/** Fiche film (RG-16). */
export function FilmPage() {
  const { id = "" } = useParams();
  const detail = useDetail<FilmDetail>(`/films/${encodeURIComponent(id)}`);

  if (detail.state === "loading") return <p className="muted" role="status">Chargement…</p>;
  if (detail.state === "notFound") return <NotFoundPage />;
  if (detail.state === "error") return <p className="form-error" role="alert">{detail.message}</p>;

  const f = detail.data;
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
        status="Pas dans ma liste"
        synopsis={f.synopsis}
      />
      <LinkList title="Séries reliées" links={f.series} to={(l) => `/serie/${l.id}`} />
    </article>
  );
}
