import express from "express";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import fileRouter from "./routes/file.routes.js";
dotenv.config();

const port = process.env.PORT || 8003;

const app = express();
app.use(express.json());

app.use("/", fileRouter);

app.get("/", (req, res) => {
	res.json({
		message: "Hello from File service",
	});
});

app.listen(port, () => {
	connectDB();
	console.log(`File service running at ${port}`);
});
