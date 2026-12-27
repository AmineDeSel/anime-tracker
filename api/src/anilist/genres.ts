// H7 : liste fixe des genres AniList (requête GenreCollection, décembre 2026), avec leur
// libellé français. « Hentai » est exclu : les fiches « adulte » ne font pas partie du catalogue (H2).
export const GENRES: { value: string; label: string }[] = [
  { value: "Action", label: "Action" },
  { value: "Adventure", label: "Aventure" },
  { value: "Comedy", label: "Comédie" },
  { value: "Drama", label: "Drame" },
  { value: "Ecchi", label: "Ecchi" },
  { value: "Fantasy", label: "Fantasy" },
  { value: "Horror", label: "Horreur" },
  { value: "Mahou Shoujo", label: "Magical girl" },
  { value: "Mecha", label: "Mecha" },
  { value: "Music", label: "Musique" },
  { value: "Mystery", label: "Mystère" },
  { value: "Psychological", label: "Psychologique" },
  { value: "Romance", label: "Romance" },
  { value: "Sci-Fi", label: "Science-fiction" },
  { value: "Slice of Life", label: "Tranche de vie" },
  { value: "Sports", label: "Sport" },
  { value: "Supernatural", label: "Surnaturel" },
  { value: "Thriller", label: "Thriller" },
];

export const GENRE_VALUES = new Set(GENRES.map((g) => g.value));
