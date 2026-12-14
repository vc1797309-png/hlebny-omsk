import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import path from "node:path";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();
const staticDir = process.env.STATIC_DIR;

app.disable("x-powered-by");
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
if (process.env.NODE_ENV !== "production") {
  app.use(cors());
} else if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }));
}
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use("/api", router);
app.use("/api", (_request, response) => {
  response.status(404).json({ error: "Маршрут API не найден." });
});

if (staticDir) {
  app.use(
    express.static(staticDir, {
      index: false,
      setHeaders(response, filePath) {
        const isHashedAsset = filePath.includes(`${path.sep}assets${path.sep}`);
        response.setHeader(
          "Cache-Control",
          isHashedAsset ? "public, max-age=31536000, immutable" : "no-cache",
        );
        response.setHeader("X-Content-Type-Options", "nosniff");
      },
    }),
  );

  app.get("/{*splat}", (request, response, next) => {
    if (!request.accepts("html")) {
      next();
      return;
    }
    response.setHeader("Cache-Control", "no-cache");
    response.sendFile(path.join(staticDir, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "ZodError"
  ) {
    response.status(400).json({ error: "Проверьте заполненные поля." });
    return;
  }
  logger.error({ err: error }, "API request failed");
  response.status(500).json({ error: "Не удалось выполнить запрос. Попробуйте ещё раз." });
});

export default app;
