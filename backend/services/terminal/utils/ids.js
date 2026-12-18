// MongoDB ObjectIds are 24 hex characters
export const isId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
