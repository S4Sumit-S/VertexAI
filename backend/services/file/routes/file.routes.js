import express from "express";
import {
	createFile,
	createFolder,
	createRootFolder,
	deleteFile,
	deleteProjectFiles,
	getFileOrFolder,
	getTree,
	updateFile,
} from "../controllers/file.controller.js";

const fileRouter = express.Router();

// Internal routes: only the project service calls these. The gateway blocks them.
fileRouter.post("/create-root-folder", createRootFolder);
fileRouter.delete("/project/:projectId", deleteProjectFiles);

fileRouter.post("/create-folder", createFolder);
fileRouter.post("/create-file", createFile);
fileRouter.patch("/update/:id", updateFile);
fileRouter.get("/tree/:id", getTree);
fileRouter.delete("/:id", deleteFile);
fileRouter.get("/:id", getFileOrFolder);

export default fileRouter;
