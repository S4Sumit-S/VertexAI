// Calls to the other services. They go service-to-service (not through the gateway).
// Set FILE_SERVICE_URL and TERMINAL_SERVICE_URL in the project service's .env

const request = async (url, { method = "GET", userId, body } = {}) => {
	const response = await fetch(url, {
		method,
		headers: {
			"Content-Type": "application/json",
			"x-user-id": String(userId),
		},
		body: body ? JSON.stringify(body) : undefined,
	});

	let data = null;
	try {
		data = await response.json();
	} catch {}

	if (!response.ok) {
		throw new Error(data?.message || `Request failed with status ${response.status}`);
	}

	return data;
};

export const createRootFolder = ({ projectId, projectName, userId }) => {
	return request(`${process.env.FILE_SERVICE_URL}/create-root-folder`, {
		method: "POST",
		userId,
		body: { projectId, projectName },
	});
};

export const deleteProjectFiles = ({ projectId, userId }) => {
	return request(`${process.env.FILE_SERVICE_URL}/project/${projectId}`, {
		method: "DELETE",
		userId,
	});
};

// Removes the project's terminal container. Optional: skipped if the terminal service isn't set up.
export const removeWorkspace = async ({ projectId, userId }) => {
	if (!process.env.TERMINAL_SERVICE_URL) {
		return null;
	}

	return request(`${process.env.TERMINAL_SERVICE_URL}/workspace/${projectId}`, {
		method: "DELETE",
		userId,
	});
};
