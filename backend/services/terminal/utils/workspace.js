import { PassThrough } from "stream";
import tar from "tar-stream";
import docker from "../config/docker.js";
import { getTree } from "./services.js";

// Each project gets one container. Its files live in /home/node/app,
// owned by the unprivileged "node" user that every command runs as.
export const HOME_DIR = "/home/node";
export const APP_DIR = `${HOME_DIR}/app`;
export const PREVIEW_PORT = 5173;

const MANIFEST = `${HOME_DIR}/.vertexai-files.json`;
const PREVIEW_PID = `${HOME_DIR}/.vertexai-preview.pid`;
export const PREVIEW_LOG = `${HOME_DIR}/.vertexai-preview.log`;

const NODE_UID = 1000;
const image = () => process.env.WORKSPACE_IMAGE || "node:22-alpine";
const containerName = (projectId) => `vertexai-${projectId}`;

// ---------- activity tracking (for the idle cleanup) ----------

const lastActive = new Map();
const openSessions = new Map();
const serviceStartedAt = Date.now();

export const touch = (projectId) => {
	lastActive.set(projectId, Date.now());
};

export const sessionOpened = (projectId) => {
	openSessions.set(projectId, (openSessions.get(projectId) || 0) + 1);
	touch(projectId);
};

export const sessionClosed = (projectId) => {
	const count = (openSessions.get(projectId) || 1) - 1;
	if (count <= 0) {
		openSessions.delete(projectId);
	} else {
		openSessions.set(projectId, count);
	}
	touch(projectId);
};

// ---------- containers ----------

const pullImage = async () => {
	console.log(`Pulling ${image()} (first run only)...`);
	const stream = await docker.pull(image());
	await new Promise((resolve, reject) => {
		docker.modem.followProgress(stream, (error) => (error ? reject(error) : resolve()));
	});
	console.log(`Pulled ${image()}`);
};

export const ensureImage = async () => {
	try {
		await docker.getImage(image()).inspect();
	} catch (error) {
		if (error.statusCode !== 404) throw error;
		await pullImage();
	}
};

const createContainer = async ({ projectId, userId }) => {
	const options = {
		name: containerName(projectId),
		Image: image(),
		// Keep the container alive; shells and the preview run through `docker exec`
		Cmd: ["sleep", "infinity"],
		User: "node",
		WorkingDir: HOME_DIR,
		Labels: {
			"vertexai.project": String(projectId),
			"vertexai.owner": String(userId),
		},
		ExposedPorts: { [`${PREVIEW_PORT}/tcp`]: {} },
		HostConfig: {
			// Docker picks a free host port for the Vite preview
			PortBindings: {
				[`${PREVIEW_PORT}/tcp`]: [{ HostIp: process.env.PREVIEW_BIND || "127.0.0.1", HostPort: "" }],
			},
			Memory: 1024 * 1024 * 1024, // 1 GB
			NanoCpus: 1_000_000_000, // 1 CPU
			PidsLimit: 512,
			CapDrop: ["ALL"],
			SecurityOpt: ["no-new-privileges"],
		},
	};

	try {
		return await docker.createContainer(options);
	} catch (error) {
		if (error.statusCode !== 404) throw error;
		// Image isn't there yet
		await pullImage();
		return docker.createContainer(options);
	}
};

// One start-up at a time per project (two tabs opening at once would clash)
const starting = new Map();

export const getWorkspace = async ({ projectId, userId }) => {
	if (starting.has(projectId)) {
		return starting.get(projectId);
	}

	const task = (async () => {
		let container = docker.getContainer(containerName(projectId));
		let info;

		try {
			info = await container.inspect();
		} catch (error) {
			if (error.statusCode !== 404) throw error;
			container = await createContainer({ projectId, userId });
			info = await container.inspect();
		}

		if (info.Config.Labels?.["vertexai.owner"] !== String(userId)) {
			const error = new Error("This workspace belongs to someone else");
			error.status = 403;
			throw error;
		}

		if (!info.State.Running) {
			await container.start();
		}

		touch(projectId);
		return container;
	})();

	starting.set(projectId, task);
	try {
		return await task;
	} finally {
		starting.delete(projectId);
	}
};

// Returns the container only if it's already running (never starts one)
export const getRunningWorkspace = async ({ projectId, userId }) => {
	const container = docker.getContainer(containerName(projectId));
	try {
		const info = await container.inspect();
		if (info.Config.Labels?.["vertexai.owner"] !== String(userId) || !info.State.Running) {
			return null;
		}
		return container;
	} catch (error) {
		if (error.statusCode === 404) return null;
		throw error;
	}
};

export const removeWorkspace = async ({ projectId, userId }) => {
	const container = docker.getContainer(containerName(projectId));
	try {
		const info = await container.inspect();
		if (info.Config.Labels?.["vertexai.owner"] !== String(userId)) {
			const error = new Error("This workspace belongs to someone else");
			error.status = 403;
			throw error;
		}
		await container.remove({ force: true });
	} catch (error) {
		if (error.statusCode === 404) return false;
		throw error;
	}

	lastActive.delete(projectId);
	openSessions.delete(projectId);
	return true;
};

// ---------- running commands ----------

// Runs a command to completion and returns its output
export const runCommand = async (container, Cmd, { workdir = HOME_DIR } = {}) => {
	const exec = await container.exec({
		Cmd,
		AttachStdout: true,
		AttachStderr: true,
		User: "node",
		WorkingDir: workdir,
	});

	const stream = await exec.start({ hijack: true, stdin: false });
	const stdout = new PassThrough();
	const stderr = new PassThrough();
	let out = "";
	let err = "";
	stdout.on("data", (chunk) => (out += chunk));
	stderr.on("data", (chunk) => (err += chunk));
	container.modem.demuxStream(stream, stdout, stderr);

	await new Promise((resolve, reject) => {
		stream.on("end", resolve);
		stream.on("close", resolve);
		stream.on("error", reject);
	});

	// The exit code can lag a moment behind the end of the output
	let info = await exec.inspect();
	for (let i = 0; i < 10 && info.Running; i++) {
		await new Promise((resolve) => setTimeout(resolve, 50));
		info = await exec.inspect();
	}

	return { exitCode: info.ExitCode, stdout: out, stderr: err };
};

// Starts a command in the background and returns straight away
export const runDetached = async (container, Cmd, { workdir = HOME_DIR } = {}) => {
	const exec = await container.exec({
		Cmd,
		AttachStdout: false,
		AttachStderr: false,
		User: "node",
		WorkingDir: workdir,
	});
	await exec.start({ Detach: true });
};

// ---------- file sync (Explorer -> container) ----------

// File names come from users, so refuse anything that could walk out of the folder
const isSafeName = (name) =>
	typeof name === "string" &&
	name.length > 0 &&
	name !== "." &&
	name !== ".." &&
	!/[\\/\0]/.test(name);

const collectEntries = (nodes, prefix, entries) => {
	for (const node of nodes || []) {
		if (!isSafeName(node.name)) continue;
		const path = `${prefix}/${node.name}`;

		if (node.type === "folder") {
			entries.push({ path, type: "directory" });
			collectEntries(node.children, path, entries);
		} else {
			entries.push({ path, type: "file", content: node.content || "" });
		}
	}
	return entries;
};

const buildArchive = async (entries, manifest) => {
	const pack = tar.pack();
	const owner = { uid: NODE_UID, gid: NODE_UID, mtime: new Date() };

	pack.entry({ name: "app", type: "directory", mode: 0o755, ...owner });
	for (const entry of entries) {
		if (entry.type === "directory") {
			pack.entry({ name: entry.path, type: "directory", mode: 0o755, ...owner });
		} else {
			pack.entry({ name: entry.path, mode: 0o644, ...owner }, Buffer.from(entry.content, "utf8"));
		}
	}
	pack.entry({ name: ".vertexai-files.json", mode: 0o644, ...owner }, JSON.stringify(manifest));
	pack.finalize();

	const chunks = [];
	for await (const chunk of pack) {
		chunks.push(chunk);
	}
	return Buffer.concat(chunks);
};

const readManifest = async (container) => {
	const { exitCode, stdout } = await runCommand(container, ["cat", MANIFEST]);
	if (exitCode !== 0) return [];
	try {
		const list = JSON.parse(stdout);
		return Array.isArray(list) ? list : [];
	} catch {
		return [];
	}
};

// Copies the project's files from the file service into the container.
// Files that were synced before but are gone from the Explorer get removed;
// anything created only in the terminal (node_modules, dist, ...) is left alone.
export const syncWorkspace = async ({ container, projectId, userId }) => {
	const tree = await getTree({ projectId, userId });
	const root = (tree || []).find((node) => !node.parentId) || null;
	const entries = root ? collectEntries(root.children, "app", []) : [];
	const paths = entries.map((entry) => entry.path);

	const previous = await readManifest(container);
	const current = new Set(paths);
	const removed = previous.filter(
		(path) => typeof path === "string" && path.startsWith("app/") && !current.has(path),
	);

	if (removed.length) {
		await runCommand(container, ["rm", "-rf", "--", ...removed]);
	}

	const archive = await buildArchive(entries, paths);
	await container.putArchive(archive, { path: HOME_DIR });

	touch(projectId);
	return { files: entries.filter((entry) => entry.type === "file").length, removed: removed.length, root };
};

// ---------- preview (React + Vite) ----------

export const isViteProject = (root) => {
	const pkg = (root?.children || []).find((node) => node.type === "file" && node.name === "package.json");
	if (!pkg) return false;
	try {
		const json = JSON.parse(pkg.content || "{}");
		return Boolean(json.dependencies?.vite || json.devDependencies?.vite);
	} catch {
		return false;
	}
};

export const getPreviewHostPort = async (container) => {
	const info = await container.inspect();
	return info.NetworkSettings?.Ports?.[`${PREVIEW_PORT}/tcp`]?.[0]?.HostPort || null;
};

export const stopPreview = async (container) => {
	// The [v] / [n] trick stops pkill from matching this command itself
	await runCommand(container, [
		"sh",
		"-c",
		`pkill -f "[v]ite --host 0.0.0.0 --port ${PREVIEW_PORT}"; pkill -f "[n]pm install"; ` +
			`[ -f ${PREVIEW_PID} ] && kill $(cat ${PREVIEW_PID}) 2>/dev/null; rm -f ${PREVIEW_PID}; true`,
	]);
};

export const startPreview = async (container) => {
	await stopPreview(container);

	// The launcher writes its PID, then becomes `npm install && vite` (same PID),
	// so the PID file tells us whether the preview is still running
	const command =
		`npm install --no-audit --no-fund && ` +
		`exec npx vite --host 0.0.0.0 --port ${PREVIEW_PORT} --strictPort`;

	await runDetached(
		container,
		["sh", "-c", `echo $$ > ${PREVIEW_PID}; exec sh -c '${command}' > ${PREVIEW_LOG} 2>&1`],
		{ workdir: APP_DIR },
	);
};

export const isPreviewProcessAlive = async (container) => {
	const { stdout } = await runCommand(container, [
		"sh",
		"-c",
		`[ -f ${PREVIEW_PID} ] && kill -0 $(cat ${PREVIEW_PID}) 2>/dev/null && echo alive || echo dead`,
	]);
	return stdout.trim() === "alive";
};

export const readPreviewLog = async (container, lines = 30) => {
	const { exitCode, stdout } = await runCommand(container, ["tail", "-n", String(lines), PREVIEW_LOG]);
	return exitCode === 0 ? stdout : "";
};

// ---------- idle cleanup ----------

export const startIdleCleanup = () => {
	const idleMs = Number(process.env.IDLE_MINUTES || 30) * 60 * 1000;

	const check = async () => {
		try {
			const containers = await docker.listContainers({
				filters: { label: ["vertexai.project"], status: ["running"] },
			});

			for (const info of containers) {
				const projectId = info.Labels["vertexai.project"];
				if (openSessions.get(projectId)) continue;

				const last = lastActive.get(projectId) || serviceStartedAt;
				if (Date.now() - last > idleMs) {
					console.log(`Stopping idle workspace ${projectId}`);
					await docker.getContainer(info.Id).stop({ t: 5 }).catch(() => {});
					lastActive.delete(projectId);
				}
			}
		} catch (error) {
			console.log("Idle cleanup error:", error.message);
		}
	};

	return setInterval(check, 60 * 1000);
};
