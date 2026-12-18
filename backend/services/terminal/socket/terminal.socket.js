import { StringDecoder } from "string_decoder";
import { WebSocketServer } from "ws";
import { isId } from "../utils/ids.js";
import { verifyProject } from "../utils/services.js";
import { APP_DIR, getWorkspace, sessionClosed, sessionOpened, syncWorkspace, touch } from "../utils/workspace.js";

// Messages
//   browser -> server: { type: "input", data } | { type: "resize", cols, rows }
//   server -> browser: { type: "output", data } | { type: "status", message }
//                      { type: "error", message } | { type: "exit" }

const ESC = "\x1b";
// Prompt: "~/app $ " with the path in sky blue (\[ \] tell the shell the colour codes take no space)
const PROMPT = `\\[${ESC}[38;5;117m\\]\\w\\[${ESC}[0m\\] $ `;

const send = (ws, message) => {
	if (ws.readyState === ws.OPEN) {
		ws.send(JSON.stringify(message));
	}
};

const rejectUpgrade = (socket, status, text) => {
	socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
	socket.destroy();
};

const handleConnection = async (ws, { projectId, userId }) => {
	sessionOpened(projectId);

	let exec = null;
	let stream = null;
	let pendingSize = null;
	const pendingInput = [];
	const decoder = new StringDecoder("utf8");

	const resize = (size) => {
		if (!exec || !size?.cols || !size?.rows) return;
		exec.resize({ w: Math.floor(size.cols), h: Math.floor(size.rows) }).catch(() => {});
	};

	ws.on("message", (raw) => {
		touch(projectId);
		let message;
		try {
			message = JSON.parse(raw.toString());
		} catch {
			return;
		}

		if (message.type === "input" && typeof message.data === "string") {
			if (stream) {
				stream.write(message.data);
			} else {
				pendingInput.push(message.data);
			}
		} else if (message.type === "resize") {
			pendingSize = { cols: message.cols, rows: message.rows };
			resize(pendingSize);
		}
	});

	// Keep the connection alive through proxies, and notice dead browsers
	let alive = true;
	ws.on("pong", () => (alive = true));
	const heartbeat = setInterval(() => {
		if (!alive) return ws.terminate();
		alive = false;
		ws.ping();
	}, 30000);

	ws.on("close", () => {
		clearInterval(heartbeat);
		sessionClosed(projectId);
		if (stream) {
			// Closing stdin ends the shell
			stream.end();
			stream.destroy();
		}
	});

	try {
		send(ws, { type: "status", message: "Starting workspace..." });
		const container = await getWorkspace({ projectId, userId });

		send(ws, { type: "status", message: "Syncing files..." });
		const { files } = await syncWorkspace({ container, projectId, userId });
		send(ws, { type: "status", message: `Synced ${files} file${files == 1 ? "" : "s"}. Ready.` });

		if (ws.readyState !== ws.OPEN) return;

		exec = await container.exec({
			Cmd: ["sh"],
			AttachStdin: true,
			AttachStdout: true,
			AttachStderr: true,
			Tty: true,
			User: "node",
			WorkingDir: APP_DIR,
			Env: ["TERM=xterm-256color", "COLORTERM=truecolor", `PS1=${PROMPT}`, "HOME=/home/node"],
		});

		stream = await exec.start({ hijack: true, stdin: true, Tty: true });
		resize(pendingSize);

		stream.on("data", (chunk) => {
			touch(projectId);
			send(ws, { type: "output", data: decoder.write(chunk) });
		});

		stream.on("end", () => {
			send(ws, { type: "exit" });
			ws.close();
		});

		stream.on("error", (error) => {
			send(ws, { type: "error", message: error.message });
			ws.close();
		});

		for (const data of pendingInput.splice(0)) {
			stream.write(data);
		}

		if (ws.readyState !== ws.OPEN) {
			stream.end();
			stream.destroy();
		}
	} catch (error) {
		console.log("Terminal session error:", error);
		send(ws, { type: "error", message: error.status ? error.message : "Could not start the terminal" });
		ws.close();
	}
};

export const attachTerminalSocket = (server) => {
	const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

	server.on("upgrade", async (req, socket, head) => {
		try {
			// The gateway forwards /api/terminal/ws/:projectId here as /ws/:projectId
			const match = req.url?.match(/^\/ws\/([^/?#]+)/);
			const projectId = match?.[1];
			const userId = req.headers["x-user-id"];

			if (!projectId || !isId(projectId)) {
				return rejectUpgrade(socket, 400, "Bad Request");
			}

			if (!userId) {
				return rejectUpgrade(socket, 401, "Unauthorized");
			}

			if (!(await verifyProject({ projectId, userId }))) {
				return rejectUpgrade(socket, 404, "Not Found");
			}

			wss.handleUpgrade(req, socket, head, (ws) => {
				handleConnection(ws, { projectId, userId });
			});
		} catch (error) {
			console.log("Terminal upgrade error:", error);
			rejectUpgrade(socket, 500, "Internal Server Error");
		}
	});

	return wss;
};
