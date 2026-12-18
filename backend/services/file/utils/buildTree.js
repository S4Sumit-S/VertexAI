// files must be plain objects (use .lean() on the query)
export const buildTree = (files) => {
	const map = {};
	const tree = [];

	files.forEach((file) => {
		map[file._id.toString()] = { ...file, children: [] };
	});

	files.forEach((file) => {
		const id = file._id.toString();
		if (file.parentId) {
			const parent = map[file.parentId.toString()];
			if (parent) {
				parent.children.push(map[id]);
			}
		} else {
			tree.push(map[id]);
		}
	});

	return tree;
};
