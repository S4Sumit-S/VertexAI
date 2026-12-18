import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import projectRouter from "./routes/project.routes.js";

const port = process.env.PORT || 8002;

const app = express();
app.use(express.json());

app.use("/", projectRouter);

app.get("/", (req, res) => {
	res.json({
		message: "Hello from project service",
	});
});

connectDB().then(() => {
	app.listen(port, () => {
		console.log(`Project service running at ${port}`);
	});
});
