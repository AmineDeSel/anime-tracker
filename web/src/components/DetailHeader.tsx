import type { ReactNode } from "react";

interface Props {
  title: string;
  image: string | null;
  genres: string[];
  facts: ReactNode;
  /** RG-14 / RG-16 : statut de l'utilisateur. */
  status: string;
  synopsis: string | null;
}

export function DetailHeader({ title, image, genres, facts, status, synopsis }: Props) {
  return (
    <div className="detail-header">
      {image ? (
        <img className="detail-cover" src={image} alt="" referrerPolicy="no-referrer" width={230} height={325} />
      ) : (
        <div className="detail-cover result-noimage" aria-hidden="true" />
      )}
      <div className="detail-info">
        <h1>{title}</h1>
        <p className="detail-facts">{facts}</p>
        {genres.length > 0 && (
          <ul className="genres" aria-label="Genres">
            {genres.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        )}
        <p className="detail-status">
          <span className="muted">Mon statut :</span> <strong>{status}</strong>
        </p>
        {synopsis ? <p className="synopsis">{synopsis}</p> : <p className="muted">Pas de synopsis.</p>}
      </div>
    </div>
  );
}
