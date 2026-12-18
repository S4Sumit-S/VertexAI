import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import fileRouter from "./routes/file.routes.js";

const port = process.env.PORT || 8003;

const app = express();
app.use(express.json({ limit: "5mb" }));

app.use("/", fileRouter);

app.get("/", (req, res) => {
	res.json({
		message: "Hello from File service",
	});
});

connectDB().then(() => {
	app.listen(port, () => {
		console.log(`File service running at ${port}`);
	});
});
