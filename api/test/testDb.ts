// Base dédiée aux tests, recréée à chaque lancement : la base de développement n'est jamais touchée.
const host = process.env.TEST_DATABASE_HOST ?? "localhost:5432";
export const TEST_DATABASE_URL = `postgresql://anime:anime@${host}/anime_tracker_test`;
