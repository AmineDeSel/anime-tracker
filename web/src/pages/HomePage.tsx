import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";

export function HomePage() {
  const { user } = useAuth();
  return (
    <section className="hero">
      <h1>Suivez vos animes, épisode par épisode</h1>
      <p>Les saisons sont regroupées en séries pour un suivi simple.</p>
      <div className="actions">
        {user ? (
          <>
            <Link className="button" to="/recherche">
              Rechercher un anime
            </Link>
            <Link className="button button-secondary" to="/ma-liste">
              Voir ma liste
            </Link>
          </>
        ) : (
          <>
            <Link className="button" to="/inscription">
              Créer un compte
            </Link>
            <Link className="button button-secondary" to="/connexion">
              Se connecter
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
