import { Route, Routes } from "react-router";
import { AuthProvider } from "./auth/AuthContext";
import { GuestOnly, RequireAuth } from "./auth/RequireAuth";
import { Header } from "./components/Header";
import { OfflineBanner } from "./components/OfflineBanner";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { MyListPage } from "./pages/MyListPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SearchPage } from "./pages/SearchPage";
import { SeriesPage } from "./pages/SeriesPage";
import { FilmPage } from "./pages/FilmPage";

export function App() {
  return (
    <AuthProvider>
      <div className="app">
        <Header />
        <OfflineBanner />
        <main className="app-main">
          <Routes>
            {/* RG-04 : seules l'accueil, l'inscription et la connexion sont publiques. */}
            <Route path="/" element={<HomePage />} />
            <Route path="/inscription" element={<GuestOnly><RegisterPage /></GuestOnly>} />
            <Route path="/connexion" element={<GuestOnly><LoginPage /></GuestOnly>} />
            <Route path="/ma-liste" element={<RequireAuth><MyListPage /></RequireAuth>} />
            <Route path="/recherche" element={<RequireAuth><SearchPage /></RequireAuth>} />
            <Route path="/serie/:id" element={<RequireAuth><SeriesPage /></RequireAuth>} />
            <Route path="/film/:id" element={<RequireAuth><FilmPage /></RequireAuth>} />
            <Route path="*" element={<RequireAuth><NotFoundPage /></RequireAuth>} />
          </Routes>
        </main>
      </div>
    </AuthProvider>
  );
}
