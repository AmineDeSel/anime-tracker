import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";

// Page protégée (RG-04). Le contenu de ma liste arrive avec l'étape « Ma liste » (#6).
export function MyListPage() {
  const { user } = useAuth();
  return (
    <section>
      <h1>Ma liste</h1>
      <p>Bienvenue, {user?.username}. Votre liste est vide pour l'instant.</p>
      <p>
        <Link to="/recherche">Rechercher un anime</Link>
      </p>
    </section>
  );
}
