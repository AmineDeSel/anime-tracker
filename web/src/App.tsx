import { Route, Routes } from "react-router";
import { HomePage } from "./pages/HomePage";

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">Anime tracker</span>
      </header>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="*" element={<p>Page introuvable.</p>} />
        </Routes>
      </main>
    </div>
  );
}
