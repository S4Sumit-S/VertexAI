import { api } from "../utils/axios.js";

// WebSocket URL for a project's terminal, e.g. ws://localhost:8000/api/terminal/ws/<id>
export const getTerminalSocketUrl = (projectId) => {
	const base = new URL(import.meta.env.VITE_SERVER_URL || window.location.origin);
	base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
	base.pathname = `/api/terminal/ws/${projectId}`;
	return base.toString();
};

// Copies the latest files into the project's container (only if its terminal is running)
export const syncWorkspace = async (projectId) => {
	try {
		const { data } = await api.post(`/api/terminal/sync/${projectId}`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const startPreview = async (projectId) => {
	try {
		const { data } = await api.post(`/api/terminal/preview/${projectId}/start`);
		return data;
	} catch (error) {
		console.log(error);
		return { status: "failed", message: error?.response?.data?.message || "Could not start the preview" };
	}
};

export const getPreviewStatus = async (projectId) => {
	try {
		const { data } = await api.get(`/api/terminal/preview/${projectId}`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const stopPreview = async (projectId) => {
	try {
		const { data } = await api.post(`/api/terminal/preview/${projectId}/stop`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};
