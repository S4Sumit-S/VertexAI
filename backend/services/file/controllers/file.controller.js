import mongoose from "mongoose";
import File from "../models/file.model.js";
import { buildTree } from "../utils/buildTree.js";
import { getExtension, getLanguage } from "../utils/language.js";

const isId = (id) => mongoose.Types.ObjectId.isValid(id);

const duplicateNameError = (error, res) => {
	if (error?.code === 11000) {
		return res
			.status(409)
			.json({ message: "A file or folder with that name already exists here" });
	}
	return null;
};

// The parent must exist, be a folder, and belong to the same user and project
const getValidParent = async ({ parentId, projectId, userId }) => {
	const parent = await File.findOne({
		_id: parentId,
		projectId,
		owner: userId,
		isDeleted: false,
	});

	if (!parent || parent.type !== "folder") {
		return null;
	}

	return parent;
};

// Internal: called by the project service right after a project is created
export const createRootFolder = async (req, res) => {
	try {
		const { projectId, projectName } = req.body;
		const userId = req.headers["x-user-id"];
		if (!userId) {
			return res.status(401).json({ message: "userId is required to create a root folder" });
		}

		if (!projectId || !projectName) {
			return res.status(400).json({ message: "ProjectId and ProjectName is required" });
		}

		if (!isId(projectId) || !isId(userId)) {
			return res.status(400).json({ message: "Invalid id" });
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
		if (!userId) {
			return res.status(401).json({ message: "userId is required to create a folder" });
		}

		if (!projectId || !folderName?.trim() || !parentId) {
			return res
				.status(400)
				.json({ message: "projectId, parentId, and folderName are required" });
		}

		if (!isId(projectId) || !isId(parentId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const parent = await getValidParent({ parentId, projectId, userId });
		if (!parent) {
			return res.status(400).json({ message: "Invalid parent folder" });
		}

		const name = folderName.trim();
		const existingFolder = await File.findOne({
			projectId,
			parentId,
			isDeleted: false,
			name,
		});

		if (existingFolder) {
			return res.status(409).json({ message: "Folder already exists" });
		}

		const folder = await File.create({
			owner: userId,
			name,
			projectId,
			type: "folder",
			parentId,
		});

		return res.status(201).json(folder);
	} catch (error) {
		if (duplicateNameError(error, res)) return;
		console.log(error);
		return res.status(500).json({ message: "Create folder error" });
	}
};

export const createFile = async (req, res) => {
	try {
		const { projectId, fileName, parentId, content = "", language } = req.body;
		const userId = req.headers["x-user-id"];
		if (!userId) {
			return res.status(401).json({ message: "userId is required to create a file" });
		}

		if (!projectId || !fileName?.trim() || !parentId) {
			return res.status(400).json({ message: "projectId, parentId, and fileName are required" });
		}

		if (!isId(projectId) || !isId(parentId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const parent = await getValidParent({ parentId, projectId, userId });
		if (!parent) {
			return res.status(400).json({ message: "Invalid parent folder" });
		}

		const name = fileName.trim();
		const existingFile = await File.findOne({
			projectId,
			parentId,
			isDeleted: false,
			name,
		});

		if (existingFile) {
			return res.status(409).json({ message: "File already exists" });
		}

		const text = typeof content === "string" ? content : "";
		const extension = getExtension(name);

		const file = await File.create({
			owner: userId,
			name,
			projectId,
			type: "file",
			parentId,
			// the extension decides the language; fall back to what the client sent
			language: getLanguage(extension, language),
			content: text,
			extension,
			size: Buffer.byteLength(text, "utf8"),
		});

		return res.status(201).json(file);
	} catch (error) {
		if (duplicateNameError(error, res)) return;
		console.log(error);
		return res.status(500).json({ message: "Create file error" });
	}
};

export const updateFile = async (req, res) => {
	try {
		const { name, content } = req.body;
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;

		if (!userId) {
			return res.status(401).json({ message: "userId is required to update a file" });
		}

		if (!isId(fileId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const file = await File.findOne({
			_id: fileId,
			owner: userId,
			isDeleted: false,
		});

		if (!file) {
			return res.status(404).json({ message: "File not found" });
		}

		if (typeof name === "string" && name.trim() && name.trim() !== file.name) {
			if (!file.parentId) {
				return res.status(400).json({ message: "The root folder can't be renamed here" });
			}
			file.name = name.trim();
			if (file.type === "file") {
				file.extension = getExtension(file.name);
				file.language = getLanguage(file.extension);
			}
		}

		if (typeof content === "string" && file.type === "file") {
			file.content = content;
			file.size = Buffer.byteLength(content, "utf8");
		}

		await file.save();

		return res.status(200).json(file);
	} catch (error) {
		if (duplicateNameError(error, res)) return;
		console.log(error);
		return res.status(500).json({ message: "Update file Error" });
	}
};

export const deleteFile = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;

		if (!userId) {
			return res.status(401).json({ message: "userId is required to delete a file" });
		}

		if (!isId(fileId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const file = await File.findOne({
			owner: userId,
			_id: fileId,
			isDeleted: false,
		});

		if (!file) {
			return res.status(404).json({ message: "File not found" });
		}

		if (!file.parentId) {
			return res.status(400).json({ message: "Cannot delete the root folder" });
		}

		// A folder takes everything inside it along with it
		const ids = [file._id];
		if (file.type === "folder") {
			for (let i = 0; i < ids.length; i++) {
				const children = await File.find({ parentId: ids[i], isDeleted: false }, "_id");
				ids.push(...children.map((child) => child._id));
			}
		}

		await File.updateMany({ _id: { $in: ids } }, { isDeleted: true });

		return res.status(200).json({ message: "File deleted successfully", deleted: ids.length });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Delete file error" });
	}
};

// Internal: called by the project service when a project is deleted
export const deleteProjectFiles = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const { projectId } = req.params;

		if (!userId) {
			return res.status(401).json({ message: "userId is required to delete project files" });
		}

		if (!isId(projectId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const result = await File.updateMany(
			{ projectId, owner: userId, isDeleted: false },
			{ isDeleted: true },
		);

		return res.status(200).json({ message: "Project files deleted", deleted: result.modifiedCount });
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "Delete project files error" });
	}
};

export const getFileOrFolder = async (req, res) => {
	try {
		const userId = req.headers["x-user-id"];
		const fileId = req.params.id;

		if (!userId) {
			return res.status(401).json({ message: "userId is required to get a file" });
		}

		if (!isId(fileId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		const file = await File.findOne({
			owner: userId,
			_id: fileId,
			isDeleted: false,
		});

		if (!file) {
			return res.status(404).json({ message: "File not found" });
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

		if (!userId) {
			return res.status(401).json({ message: "userId is required to get the tree" });
		}

		if (!isId(projectId)) {
			return res.status(400).json({ message: "Invalid id" });
		}

		// Folders first ("folder" > "file"), then alphabetical
		const files = await File.find({
			projectId,
			owner: userId,
			isDeleted: false,
		})
			.sort({ type: -1, name: 1 })
			.lean();

		const tree = buildTree(files);
		return res.status(200).json(tree);
	} catch (error) {
		console.log(error);
		return res.status(500).json({ message: "getTree error" });
	}
};
