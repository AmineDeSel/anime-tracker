import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // RG-31 : la wishlist est ma liste filtrée sur « wishlist » ; les deux liens partagent la page.
  const onList = location.pathname === "/ma-liste";
  const onWishlist = onList && new URLSearchParams(location.search).get("statut") === "wishlist";

  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function onLogout() {
    setLogoutError(null);
    // D'abord l'accueil (page publique), puis la fermeture de la session : sinon la page
    // protégée affichée redirigerait vers la connexion entre-temps.
    navigate("/", { replace: true });
    try {
      await logout();
    } catch {
      setLogoutError("Déconnexion impossible : vérifiez votre connexion et réessayez.");
    }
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
            <Link to="/ma-liste" className={onList && !onWishlist ? "active" : undefined} aria-current={onList && !onWishlist ? "page" : undefined}>
              Ma liste
            </Link>
            <Link to="/ma-liste?statut=wishlist" className={onWishlist ? "active" : undefined} aria-current={onWishlist ? "page" : undefined}>
              Wishlist
            </Link>
            <span className="app-user" aria-label="Utilisateur connecté">
              {user.username}
            </span>
            {/* RG-06 : la déconnexion est accessible depuis toutes les pages. */}
            <button type="button" className="link-button" onClick={onLogout}>
              Se déconnecter
            </button>
            {logoutError && (
              <span className="header-error" role="alert">
                {logoutError}
              </span>
            )}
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
