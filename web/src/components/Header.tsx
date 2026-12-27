import { Link, NavLink, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function onLogout() {
    // D'abord l'accueil (page publique), puis la fermeture de la session : sinon la page
    // protégée affichée redirigerait vers la connexion entre-temps.
    navigate("/", { replace: true });
    await logout();
  }

  return (
    <header className="app-header">
      <Link to="/" className="app-title">
        Anime tracker
      </Link>
      <nav className="app-nav" aria-label="Navigation principale">
        {user ? (
          <>
            <NavLink to="/recherche">Recherche</NavLink>
            <NavLink to="/ma-liste">Ma liste</NavLink>
            <span className="app-user" aria-label="Utilisateur connecté">
              {user.username}
            </span>
            {/* RG-06 : la déconnexion est accessible depuis toutes les pages. */}
            <button type="button" className="link-button" onClick={onLogout}>
              Se déconnecter
            </button>
          </>
        ) : user === null ? (
          <>
            <NavLink to="/connexion">Connexion</NavLink>
            <NavLink to="/inscription">Inscription</NavLink>
          </>
        ) : null}
      </nav>
    </header>
  );
}
