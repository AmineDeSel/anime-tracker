import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../api";
import { useAuth } from "../auth/AuthContext";
import { Field } from "../components/Field";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFields({});
    setPending(true);
    try {
      await register(username, password);
      navigate("/ma-liste", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setFields(err.fields);
      else setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>Créer un compte</h1>
      <form onSubmit={onSubmit} noValidate>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Field
          label="Nom d'utilisateur"
          name="username"
          autoComplete="username"
          hint="3 à 20 caractères : lettres, chiffres et tiret bas (_)."
          error={fields.username}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <Field
          label="Mot de passe"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="Au moins 8 caractères, dont une lettre et un chiffre."
          error={fields.password}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" className="button" disabled={pending}>
          {pending ? "Création…" : "Créer mon compte"}
        </button>
      </form>
      <p>
        Déjà un compte ? <Link to="/connexion">Se connecter</Link>
      </p>
    </section>
  );
}
