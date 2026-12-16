// FIX: load .env before any other import runs (ES imports are evaluated first,
// so dotenv.config() further down was too late for llm.js / fetchFileAPIs.js)
import "dotenv/config";
console.log(
  "OpenRouter key:",
  process.env.OPENROUTER_API_KEY?.slice(0, 12),
  "...",
  process.env.OPENROUTER_API_KEY?.slice(-4),
);
import express from "express";
import aiRouter from "./routes/ai.routes.js";

// FIX: was 8003, the same default as the file service
const port = process.env.PORT || 8004;

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/", (req, res) => {
  res.json({
    message: "Hello from AI service",
  });
});

app.use("/", aiRouter);

// The AI service doesn't use MongoDB yet, so there's no connectDB() here.
// When you add models, connect first and only then call app.listen().
app.listen(port, () => {
  console.log(`AI service running at ${port}`);
});
