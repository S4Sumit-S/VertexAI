import express from "express";
import {
	createFile,
	createFolder,
	createRootFolder,
	deleteFile,
	getFileOrFolder,
	getTree,
	updateFile,
} from "../controllers/file.controller.js";

const fileRouter = express.Router();

fileRouter.post("/create-root-folder", createRootFolder);
fileRouter.post("/create-folder", createFolder);
fileRouter.post("/create-file", createFile);
fileRouter.patch("/update/:id", updateFile);
fileRouter.delete("/:id", deleteFile);
fileRouter.get("/:id", getFileOrFolder);
fileRouter.get("/tree/:id", getTree);

export default fileRouter;
