-- CreateTable
CREATE TABLE "anilist_media" (
    "id" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "anilist_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anilist_queries" (
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "anilist_queries_pkey" PRIMARY KEY ("key")
);
