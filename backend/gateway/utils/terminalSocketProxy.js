import http from "http";
import redis from "../../shared/redis/redis.js";

// The terminal is a WebSocket. express-http-proxy only handles normal HTTP,
// so the gateway handles the WebSocket "upgrade" itself: it checks the session
// cookie (same as protect), adds x-user-id, and pipes the connection through.

const parseCookies = (header = "") => {
	const cookies = {};
	for (const part of header.split(";")) {
		const index = part.indexOf("=");
		if (index === -1) continue;
		const key = part.slice(0, index).trim();
		const value = part.slice(index + 1).trim();
		try {
			cookies[key] = decodeURIComponent(value);
		} catch {
			cookies[key] = value;
		}
	}
	return cookies;
};

const reject = (socket, status, text) => {
	socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
	socket.destroy();
};

const getUser = async (req) => {
	const sessionId = parseCookies(req.headers.cookie).session;
	if (!sessionId) return null;

	const result = await redis.get(`session-${sessionId}`);
	return result ? JSON.parse(result) : null;
};

export const attachTerminalSocketProxy = (server) => {
	server.on("upgrade", async (req, socket, head) => {
		socket.on("error", () => socket.destroy());

		try {
			if (!req.url?.startsWith("/api/terminal/ws/")) {
				return reject(socket, 404, "Not Found");
			}

			// Browsers send cookies with WebSockets from any site, so only accept our frontend
			const origin = req.headers.origin;
			if (process.env.FRONTEND_URL && origin !== process.env.FRONTEND_URL) {
				return reject(socket, 403, "Forbidden");
			}

			const user = await getUser(req);
			if (!user?._id) {
				return reject(socket, 401, "Unauthorized");
			}

			const target = new URL(process.env.TERMINAL_SERVICE);
			const headers = { ...req.headers, "x-user-id": String(user._id) };
			delete headers.cookie;

			const proxyReq = http.request({
				hostname: target.hostname,
				port: target.port || 80,
				method: req.method,
				path: req.url.replace(/^\/api\/terminal/, ""),
				headers,
			});

			proxyReq.on("upgrade", (proxyRes, proxySocket, proxyHead) => {
				// Pass the terminal service's 101 response back to the browser
				const lines = [`HTTP/1.1 ${proxyRes.statusCode} ${proxyRes.statusMessage}`];
				for (let i = 0; i < proxyRes.rawHeaders.length; i += 2) {
					lines.push(`${proxyRes.rawHeaders[i]}: ${proxyRes.rawHeaders[i + 1]}`);
				}
				socket.write(lines.join("\r\n") + "\r\n\r\n");

				if (proxyHead?.length) socket.write(proxyHead);
				if (head?.length) proxySocket.write(head);

				proxySocket.on("error", () => socket.destroy());
				socket.on("close", () => proxySocket.destroy());
				proxySocket.on("close", () => socket.destroy());
				proxySocket.pipe(socket).pipe(proxySocket);
			});

			// The terminal service refused the upgrade (e.g. 404 for someone else's project)
			proxyReq.on("response", (proxyRes) => {
				reject(socket, proxyRes.statusCode, proxyRes.statusMessage);
				proxyRes.resume();
			});

			proxyReq.on("error", (error) => {
				console.log("Terminal proxy error:", error.message);
				reject(socket, 502, "Bad Gateway");
			});

			proxyReq.end();
		} catch (error) {
			console.log("Terminal upgrade error:", error.message);
			reject(socket, 500, "Internal Server Error");
		}
	});
};
