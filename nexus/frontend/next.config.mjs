/** Прод: статический экспорт, который отдаёт FastAPI. Разработка: прокси /api → localhost:8000. */
const dev = process.env.NODE_ENV === "development";

const config = dev
  ? { async rewrites() { return [{ source: "/api/:path*", destination: (process.env.API_URL || "http://localhost:8000") + "/api/:path*" }]; } }
  : { output: "export", trailingSlash: true, images: { unoptimized: true } };

export default config;
