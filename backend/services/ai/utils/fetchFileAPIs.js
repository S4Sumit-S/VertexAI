import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const FILE_SERVICE_URL = process.env.FILE_SERVICE_URL;

export const createFolder = async ({
	projectId,
	parentId,
	userId,
	folderName,
}) => {
	try {
		const { data } = await axios.post(
			`${FILE_SERVICE_URL}/create-folder`,
			{ projectId, folderName, parentId },
			{
				headers: {
					"x-user-id": String(userId),
				},
			},
		);

		return data;
	} catch (error) {
		throw new Error(error);
	}
};

export const createFile = async ({
	projectId,
	fileName,
	parentId,
	content = "",
	language = "plaintext",
	userId,
}) => {
	try {
		const { data } = await axios.post(
			`${FILE_SERVICE_URL}/create-file`,
			{ projectId, fileName, parentId, content, language },
			{ headers: { "x-user-id": String(userId) } },
		);

		return data;
	} catch (error) {
		throw new Error(error);
	}
};

export const updateFile = async ({ name, content, userId, id }) => {
	try {
		const { data } = await axios.patch(
			`${FILE_SERVICE_URL}/update/${id}`,
			{ name, content },
			{ headers: { "x-user-id": String(userId) } },
		);

		return data;
	} catch (error) {
		throw new Error(error);
	}
};

export const deleteFile = async ({ userId, id }) => {
	try {
		const { data } = await axios.delete(`${FILE_SERVICE_URL}/delete/${id}`, {
			headers: {
				"x-user-id": String(userId),
			},
		});

		return data;
	} catch (error) {
		throw new Error(error);
	}
};

export const getTree = async ({ userId, projectId }) => {
	try {
		const { data } = await axios.get(`${FILE_SERVICE_URL}/tree/${projectId}`, {
			headers: { "x-user:id": String(userId) },
		});

		return data;
	} catch (error) {
		throw new Error(error);
	}
};

export const getFile = async ({ userId, fileId }) => {
	try {
		const { data } = await axios.get(`${FILE_SERVICE_URL}/${fileId}`, {
			headers: { "x-user:id": String(userId) },
		});

		return data;
	} catch (error) {
		throw new Error(error);
	}
};
