// Calls to the other services, service-to-service (not through the gateway)

const request = async (url, userId) => {
	const response = await fetch(url, {
		headers: { "x-user-id": String(userId) },
	});

	let data = null;
	try {
		data = await response.json();
	} catch {}

	if (!response.ok) {
		const error = new Error(data?.message || `Request failed with status ${response.status}`);
		error.status = response.status;
		throw error;
	}

	return data;
};

// Remember successful ownership checks for a few minutes, so a busy terminal
// doesn't ask the project service on every request
const ownerCache = new Map();
const OWNER_CACHE_MS = 5 * 60 * 1000;

export const verifyProject = async ({ projectId, userId }) => {
	const key = `${userId}:${projectId}`;
	const cached = ownerCache.get(key);
	if (cached && cached > Date.now()) {
		return true;
	}

	try {
		// The project service only returns the project to its owner
		await request(`${process.env.PROJECT_SERVICE_URL}/${projectId}`, userId);
		ownerCache.set(key, Date.now() + OWNER_CACHE_MS);
		return true;
	} catch (error) {
		if ([400, 401, 403, 404].includes(error.status)) {
			return false;
		}
		throw error;
	}
};

export const forgetProject = ({ projectId, userId }) => {
	ownerCache.delete(`${userId}:${projectId}`);
};

export const getTree = ({ projectId, userId }) => {
	return request(`${process.env.FILE_SERVICE_URL}/tree/${projectId}`, userId);
};
