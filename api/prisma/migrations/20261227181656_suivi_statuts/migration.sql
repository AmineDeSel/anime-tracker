-- CreateEnum
CREATE TYPE "series_status" AS ENUM ('wishlist', 'watching', 'completed', 'dropped');

-- CreateEnum
CREATE TYPE "film_status" AS ENUM ('wishlist', 'seen');

-- CreateTable
CREATE TABLE "user_series" (
    "user_id" INTEGER NOT NULL,
    "series_id" INTEGER NOT NULL,
    "status" "series_status" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_series_pkey" PRIMARY KEY ("user_id","series_id")
);

-- CreateTable
CREATE TABLE "watched_episodes" (
    "user_id" INTEGER NOT NULL,
    "media_id" INTEGER NOT NULL,
    "episode" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watched_episodes_pkey" PRIMARY KEY ("user_id","media_id","episode")
);

-- CreateTable
CREATE TABLE "user_films" (
    "user_id" INTEGER NOT NULL,
    "film_id" INTEGER NOT NULL,
    "status" "film_status" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_films_pkey" PRIMARY KEY ("user_id","film_id")
);

-- CreateIndex
CREATE INDEX "user_series_user_id_updated_at_idx" ON "user_series"("user_id", "updated_at");

-- CreateIndex
CREATE INDEX "user_films_user_id_updated_at_idx" ON "user_films"("user_id", "updated_at");

-- AddForeignKey
ALTER TABLE "user_series" ADD CONSTRAINT "user_series_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watched_episodes" ADD CONSTRAINT "watched_episodes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_films" ADD CONSTRAINT "user_films_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
