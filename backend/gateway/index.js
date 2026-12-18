import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import proxy from "express-http-proxy";
import { protect } from "./middleware/protect.js";
import { getCurrentUser } from "./controllers/user.controller.js";
import { proxyWithHeader } from "./utils/proxyWithHeaders.js";
import { attachTerminalSocketProxy } from "./utils/terminalSocketProxy.js";

console.log("PORT:", process.env.PORT);
console.log("FRONTEND_URL:", process.env.FRONTEND_URL);
console.log("AUTH_SERVICE:", process.env.AUTH_SERVICE);
console.log("PROJECT SERVICE:", process.env.PROJECT_SERVICE);
console.log("FILE SERVICE:", process.env.FILE_SERVICE);
console.log("AI SERVICE:", process.env.AI_SERVICE);
console.log("TERMINAL SERVICE:", process.env.TERMINAL_SERVICE);

const port = process.env.PORT || 8000;

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);

app.use(express.json({ limit: "5mb" }));
app.use(cookieParser());
app.use(morgan("dev"));

// Service-to-service routes: never reachable from the browser
app.use(
  ["/api/file/create-root-folder", "/api/file/project", "/api/terminal/workspace"],
  (req, res) => {
    res.status(403).json({ message: "Forbidden" });
  },
);

app.use("/api/auth", proxy(process.env.AUTH_SERVICE));
app.use("/api/project", protect, proxyWithHeader(process.env.PROJECT_SERVICE));
app.use("/api/file", protect, proxyWithHeader(process.env.FILE_SERVICE));
app.use("/api/ai", protect, proxyWithHeader(process.env.AI_SERVICE));
app.use("/api/terminal", protect, proxyWithHeader(process.env.TERMINAL_SERVICE));

app.get("/api/me", protect, getCurrentUser);

app.get("/", (req, res) => {
  res.json({
    message: "Gateway open",
  });
});

const server = app.listen(port, () => {
  console.log(`Gateway open at ${port}`);
});

// The terminal's WebSocket (/api/terminal/ws/:projectId)
attachTerminalSocketProxy(server);
