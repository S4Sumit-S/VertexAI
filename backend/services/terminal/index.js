import "dotenv/config";
import express from "express";
import http from "http";
import terminalRouter from "./routes/terminal.routes.js";
import { attachTerminalSocket } from "./socket/terminal.socket.js";
import { ensureImage, startIdleCleanup } from "./utils/workspace.js";

const port = process.env.PORT || 8005;
// Only the gateway should reach this service, so listen on localhost by default
const host = process.env.HOST || "127.0.0.1";

const app = express();
app.use(express.json());

app.get("/", (req, res) => {
	res.json({
		message: "Hello from Terminal service",
	});
});

app.use("/", terminalRouter);

const server = http.createServer(app);
attachTerminalSocket(server);

ensureImage()
	.catch((error) => {
		// Not fatal: the image is pulled again when the first workspace starts
		console.log("Could not prepare the workspace image. Is Docker running?", error.message);
	})
	.finally(() => {
		server.listen(port, host, () => {
			console.log(`Terminal service running at ${host}:${port}`);
		});
		startIdleCleanup();
	});
