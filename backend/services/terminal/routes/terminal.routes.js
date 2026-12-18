import express from "express";
import {
	deleteWorkspace,
	getPreviewStatus,
	startPreview,
	stopPreview,
	syncFiles,
} from "../controllers/terminal.controller.js";

const terminalRouter = express.Router();

// The interactive shell is a WebSocket at /ws/:projectId (see socket/terminal.socket.js)

terminalRouter.post("/sync/:projectId", syncFiles);
terminalRouter.post("/preview/:projectId/start", startPreview);
terminalRouter.post("/preview/:projectId/stop", stopPreview);
terminalRouter.get("/preview/:projectId", getPreviewStatus);

// Internal route: only the project service calls this. The gateway blocks it.
terminalRouter.delete("/workspace/:projectId", deleteWorkspace);

export default terminalRouter;
