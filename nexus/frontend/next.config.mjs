/**
 * Прод: статический экспорт, который отдаёт FastAPI.
 * Версия для iPad (NEXUS_DEVICE=1): статический экспорт с движком в браузере, публикуется по пути NEXUS_BASE_PATH.
 * Разработка: прокси /api → localhost:8000.
 */
const dev = process.env.NODE_ENV === "development";
const device = process.env.NEXUS_DEVICE === "1";
const basePath = device ? process.env.NEXUS_BASE_PATH || "" : "";

const config = dev
  ? { async rewrites() { return [{ source: "/api/:path*", destination: (process.env.API_URL || "http://localhost:8000") + "/api/:path*" }]; } }
  : {
      output: "export", trailingSlash: true, images: { unoptimized: true }, basePath,
      env: { NEXT_PUBLIC_DEVICE: device ? "1" : "", NEXT_PUBLIC_BASE_PATH: basePath },
    };

export default config;
