import File from "../models/file.model.js";
import { buildTree } from "../utils/buildTree.js";

export const createRootFolder = async (req, res) => {
	try {
		const { projectId, projectName } = req.body;
		const userId = req.headers["x-user-id"];
		if (!projectId || !projectName) {
			return res
				.status(400)
				.json({ message: "ProjectId and ProjectName is required" });
		}

		const existingRootFolder = await File.findOne({
			projectId,
			parentId: null,
			isDeleted: false,
		});

		if (existingRootFolder) {
			return res.status(400).json({ message: "Root folder already exists" });
		}

		const rootFolder = await File.create({
			owner: userId,
			parentId: null,
			projectId,
			name: projectName,
			type: "folder",
		});

		return res.status(201).json(rootFolder);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Create root folder error" });
	}
};

export const createFolder = async (req, res) => {
	try {
		const { projectId, folderName, parentId } = req.body;
		const userId = req.headers["x-user-id"];
		if (!projectId || !folderName || !parentId) {
			return res
				.status(400)
				.json({ message: "projectId, parentId, and folderName are required" });
		}

		const existingFolder = await File.findOne({
			owner: userId,
			projectId,
			parentId,
			isDeleted: false,
			name: folderName,
		});

		if (existingFolder) {
			return res.status(400).json({ message: "Folder already exists" });
		}

		const folder = await File.create({
			owner: userId,
			name: folderName,
			projectId,
			type: "folder",
			parentId,
		});

		return res.status(201).json(folder);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Create folder error" });
	}
};

export const createFile = async (req, res) => {
	try {
		const {
			projectId,
			fileName,
			parentId,
			content = "",
			language = "plaintext",
		} = req.body;
		const userId = req.headers["x-user-id"];
		if (!projectId || !fileName || !parentId) {
			return res
				.status(400)
				.json({ message: "projectId, parentId, and fileName are required" });
		}

		const existingFile = await File.findOne({
			owner: userId,
			projectId,
			parentId,
			isDeleted: false,
			name: fileName,
		});

		if (existingFile) {
			return res.status(400).json({ message: "File already exists" });
		}

		const extension = fileName.includes(".") ? fileName.split(".").pop() : "";

		const file = await File.create({
			owner: userId,
			name: fileName,
			projectId,
			type: "file",
			parentId: parentId || null,
			language,
			content,
			extension,
			size: content.length,
		});

		return res.status(201).json(file);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Create file error" });
	}
};

export const updateFile = async (req, res) => {
	try {
		const { name, content } = req.body;
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;

		const file = await File.findOne({
			_id: fileId,
			owner: userId,
			isDeleted: false,
		});

		if (!file) {
			return res.status(400).json({ message: "File not found" });
		}

		let extension;
		if (name) {
			file.name = name;
			extension = name.includes(".") ? name.split(".").pop() : "";
			file.extension = extension;
		}

		if (content !== undefined) {
			file.content = content;
			file.size = content.length;
		}

		await file.save();

		return res.status(200).json(file);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Update file Error" });
	}
};

export const deleteFile = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;
		let file = await File.findOne({
			owner: userId,
			_id: fileId,
			isDeleted: false,
		});
		if (!file) {
			return res.status(400).json({ message: "File not found" });
		}

		file.isDeleted = true;
		await file.save();

		return res.status(200).json({ message: "File deleted successfully" });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Delete file error" });
	}
};

export const getFileOrFolder = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;

		const file = await File.findOne({
			owner: userId,
			_id: fileId,
			isDeleted: false,
		});

		if (!file) {
			return res.status(400).json({ message: "File not found" });
		}

		return res.status(200).json(file);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Get File error" });
	}
};

export const getTree = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const projectId = req.params.id;
		const files = await File.find({
			projectId: projectId,
			owner: userId,
			isDeleted: false,
		}).sort({
			name: 1,
			type: -1,
		});

		const tree = await buildTree(files);
		return res.status(200).json(tree);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "getTree error" });
	}
};
