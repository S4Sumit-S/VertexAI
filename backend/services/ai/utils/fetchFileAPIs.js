import axios from "axios";

// Must be defined in the AI service's .env, e.g. FILE_SERVICE_URL=http://localhost:8003
const FILE_SERVICE_URL = process.env.FILE_SERVICE_URL;

const userHeaders = (userId) => ({
  headers: { "x-user-id": String(userId) },
});

// FIX: pass the file service's own message on (e.g. "File already exists")
// instead of "[object Object]" / "Request failed with status code 400",
// so the model can understand what went wrong and recover.
const toError = (error) =>
  new Error(error?.response?.data?.message || error?.message || "File service error");

export const createFolder = async ({ projectId, parentId, userId, folderName }) => {
  try {
    const { data } = await axios.post(
      `${FILE_SERVICE_URL}/create-folder`,
      { projectId, folderName, parentId },
      userHeaders(userId),
    );
    return data;
  } catch (error) {
    throw toError(error);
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
      userHeaders(userId),
    );
    return data;
  } catch (error) {
    throw toError(error);
  }
};

export const updateFile = async ({ name, content, userId, id }) => {
  try {
    const { data } = await axios.patch(
      `${FILE_SERVICE_URL}/update/${id}`,
      { name, content },
      userHeaders(userId),
    );
    return data;
  } catch (error) {
    throw toError(error);
  }
};

export const deleteFile = async ({ userId, id }) => {
  try {
    // FIX: the file service route is DELETE /:id, not /delete/:id
    const { data } = await axios.delete(`${FILE_SERVICE_URL}/${id}`, userHeaders(userId));
    return data;
  } catch (error) {
    throw toError(error);
  }
};

export const getTree = async ({ userId, projectId }) => {
  try {
    // FIX: header was "x-user:id"
    const { data } = await axios.get(`${FILE_SERVICE_URL}/tree/${projectId}`, userHeaders(userId));
    return data;
  } catch (error) {
    throw toError(error);
  }
};

export const getFile = async ({ userId, fileId }) => {
  try {
    // FIX: header was "x-user:id"
    const { data } = await axios.get(`${FILE_SERVICE_URL}/${fileId}`, userHeaders(userId));
    return data;
  } catch (error) {
    // "File not found" (the file service currently answers 400; 404 once you change it):
    // return null so the get_file tool can tell the model, instead of throwing
    if ([400, 404].includes(error?.response?.status)) {
      return null;
    }
    throw toError(error);
  }
};
