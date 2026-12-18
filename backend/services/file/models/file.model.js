import mongoose from "mongoose";

const fileSchema = new mongoose.Schema(
	{
		owner: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
		},
		parentId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "File",
			default: null,
		},
		projectId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Project",
			required: true,
		},
		name: {
			type: String,
			required: true,
		},
		type: {
			type: String,
			enum: ["file", "folder"],
			required: true,
		},
		extension: {
			type: String,
			default: "",
		},
		language: {
			type: String,
			default: "plaintext",
		},
		content: {
			type: String,
			default: "",
		},
		size: {
			type: Number,
			default: 0,
		},
		isDeleted: {
			type: Boolean,
			default: false,
		},
	},
	{ timestamps: true },
);

// Names are unique inside a folder. Deleted files don't count, so a name can be reused.
fileSchema.index(
	{ projectId: 1, parentId: 1, name: 1 },
	{ unique: true, partialFilterExpression: { isDeleted: false } },
);
fileSchema.index({ projectId: 1, owner: 1, isDeleted: 1 });

const File = mongoose.model("File", fileSchema);
export default File;
