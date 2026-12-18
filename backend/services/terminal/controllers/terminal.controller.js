import { isId } from "../utils/ids.js";
import { forgetProject, verifyProject } from "../utils/services.js";
import {
	getPreviewHostPort,
	getRunningWorkspace,
	getWorkspace,
	isPreviewProcessAlive,
	isViteProject,
	readPreviewLog,
	removeWorkspace,
	startPreview as startPreviewProcess,
	stopPreview as stopPreviewProcess,
	syncWorkspace,
	touch,
} from "../utils/workspace.js";


// Remembers which projects had a preview started, to tell "failed" from "never started"
const startedPreviews = new Set();

// Checks the user and the project, and sends the error response if something's wrong
const checkAccess = async (req, res) => {
	const userId = req.headers["x-user-id"];
	const { projectId } = req.params;

	if (!userId) {
		res.status(401).json({ message: "userId is required to use the terminal" });
		return null;
	}

	if (!isId(projectId)) {
		res.status(400).json({ message: "Invalid project id" });
		return null;
	}

	if (!(await verifyProject({ projectId, userId }))) {
		res.status(404).json({ message: "No such project exists" });
		return null;
	}

	return { userId, projectId };
};

const previewUrl = (hostPort) => {
	const host = process.env.PREVIEW_HOST || "localhost";
	return hostPort ? `http://${host}:${hostPort}` : null;
};

// Does the Vite dev server answer yet?
const isResponding = async (hostPort) => {
	if (!hostPort) return false;
	const host = process.env.PREVIEW_CHECK_HOST || "127.0.0.1";
	try {
		await fetch(`http://${host}:${hostPort}`, { signal: AbortSignal.timeout(1500) });
		return true;
	} catch {
		return false;
	}
};

// Called after files change. Only syncs a workspace that's already running:
// saving a file should never start a container.
export const syncFiles = async (req, res) => {
	try {
		const access = await checkAccess(req, res);
		if (!access) return;

		const container = await getRunningWorkspace(access);
		if (!container) {
			return res.status(200).json({ synced: false });
		}

		const result = await syncWorkspace({ container, ...access });
		return res.status(200).json({ synced: true, files: result.files, removed: result.removed });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Sync files error" });
	}
};

export const startPreview = async (req, res) => {
	try {
		const access = await checkAccess(req, res);
		if (!access) return;

		const container = await getWorkspace(access);
		const { root } = await syncWorkspace({ container, ...access });

		if (!isViteProject(root)) {
			return res.status(400).json({
				message: "The terminal preview is for React + Vite projects (package.json with vite)",
			});
		}

		await startPreviewProcess(container);
		startedPreviews.add(access.projectId);

		const hostPort = await getPreviewHostPort(container);
		return res.status(200).json({ status: "starting", url: previewUrl(hostPort) });
	} catch (error) {
		console.log(error);
		return res.status(error.status || 500).json({ message: error.status ? error.message : "Start preview error" });
	}
};

export const getPreviewStatus = async (req, res) => {
	try {
		const access = await checkAccess(req, res);
		if (!access) return;

		const container = await getRunningWorkspace(access);
		if (!container) {
			startedPreviews.delete(access.projectId);
			return res.status(200).json({ status: "stopped", url: null, log: "" });
		}

		touch(access.projectId);

		const hostPort = await getPreviewHostPort(container);
		const alive = await isPreviewProcessAlive(container);
		const log = await readPreviewLog(container);

		let status = "stopped";
		if (alive) {
			status = (await isResponding(hostPort)) ? "running" : "starting";
		} else if (startedPreviews.has(access.projectId)) {
			status = "failed";
		}

		return res.status(200).json({ status, url: previewUrl(hostPort), log });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Preview status error" });
	}
};

export const stopPreview = async (req, res) => {
	try {
		const access = await checkAccess(req, res);
		if (!access) return;

		startedPreviews.delete(access.projectId);
		const container = await getRunningWorkspace(access);
		if (container) {
			await stopPreviewProcess(container);
		}

		return res.status(200).json({ status: "stopped" });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Stop preview error" });
	}
};

// Internal: called by the project service after a project is deleted.
// The project is already gone, so this checks the container's owner label instead.
export const deleteWorkspace = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const { projectId } = req.params;

		if (!userId) {
			return res.status(401).json({ message: "userId is required to delete a workspace" });
		}

		if (!isId(projectId)) {
			return res.status(400).json({ message: "Invalid project id" });
		}

		const removed = await removeWorkspace({ projectId, userId });
		startedPreviews.delete(projectId);
		forgetProject({ projectId, userId });

		return res.status(200).json({ removed });
	} catch (error) {
		console.log(error);
		return res.status(error.status || 500).json({ message: error.status ? error.message : "Delete workspace error" });
	}
};
