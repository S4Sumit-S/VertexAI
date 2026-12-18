// Maps a file extension to the Monaco editor language id
const languages = {
	js: "javascript",
	jsx: "javascript",
	mjs: "javascript",
	cjs: "javascript",
	ts: "typescript",
	tsx: "typescript",
	html: "html",
	htm: "html",
	css: "css",
	scss: "scss",
	less: "less",
	json: "json",
	md: "markdown",
	py: "python",
	java: "java",
	c: "c",
	h: "c",
	cpp: "cpp",
	cs: "csharp",
	go: "go",
	rs: "rust",
	php: "php",
	rb: "ruby",
	sh: "shell",
	yml: "yaml",
	yaml: "yaml",
	xml: "xml",
	svg: "xml",
	sql: "sql",
};

export const getExtension = (name = "") => {
	const parts = name.split(".");
	// "Makefile" has no extension; ".gitignore" is treated as "gitignore"
	return parts.length > 1 ? parts.pop().toLowerCase() : "";
};

export const getLanguage = (extension, fallback) => {
	if (languages[extension]) {
		return languages[extension];
	}
	// keep a sensible language the client sent, but never a bare extension like "jsx"
	if (fallback && Object.values(languages).includes(fallback)) {
		return fallback;
	}
	return "plaintext";
};
