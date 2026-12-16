import { api } from "../utils/axios.js";

export const createRootFolder = async ({ projectId, projectName }) => {
	try {
		const { data } = await api.post("/api/file/create-root-folder", {
			projectId,
			projectName,
		});
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const createFolder = async ({ projectId, folderName, parentId }) => {
	try {
		const { data } = await api.post("/api/file/create-folder", {
			projectId,
			folderName,
			parentId,
		});
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const createFile = async ({
	projectId,
	fileName,
	parentId,
	content = "",
	language = "plaintext",
}) => {
	try {
		const data = await api.post(`api/file/create-file`, {
			projectId,
			fileName,
			parentId,
			content,
			language,
		});

		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const updateFile = async ({ name, content = "", id }) => {
	try {
		const { data } = await api.patch(`/api/file/update/${id}`, {
			name,
			content,
		});
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const deleteFile = async (id) => {
	try {
		const { data } = await api.delete(`/api/file/${id}`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const getFile = async (id) => {
	try {
		const { data } = await api.get(`/api/file/${id}`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};

export const getTree = async (projectId) => {
	try {
		const { data } = await api.get(`/api/file/tree/${projectId}`);
		return data;
	} catch (error) {
		console.log(error);
		return null;
	}
};
