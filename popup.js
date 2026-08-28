const STORAGE_KEY = "assistantCypressDataV1";
const TEST_FILES_FIND_COMMAND = 'find . -name "*.cy.ts"';
const ENVIRONMENT_OPTIONS = ["local dev", "dev container", "local prod"];
const HEADLESS_SCRIPT_FILE_NAME = "run-pass.js";
const HEADLESS_RESULT_FILE_NAME = "pass-result.json";

const STATUS_OPTIONS = ["ignore", "succes", "echec"];
const STATUS_LABELS = {
	ignore: "ignore",
	succes: "succes",
	echec: "echec"
};
const STATUS_TITLES = {
	ignore: "Ignoré",
	succes: "Succès",
	echec: "Échec"
};
const STATUS_ICONS = {
	ignore: "⚪",
	succes: "🟢",
	echec: "🔴"
};

const elements = {
	newPassLauncher: document.getElementById("new-pass-launcher"),
	showNewPassBtn: document.getElementById("show-new-pass-btn"),
	newPassPanel: document.getElementById("new-pass-panel"),
	modeManualBtn: document.getElementById("mode-manual-btn"),
	modeScriptBtn: document.getElementById("mode-script-btn"),
	headlessScriptOptions: document.getElementById("headless-script-options"),
	scriptUrlSelect: document.getElementById("script-url-select"),
	scriptApiUrlSelect: document.getElementById("script-api-url-select"),
	generateScriptBtn: document.getElementById("generate-script-btn"),
	cancelNewPassBtn: document.getElementById("cancel-new-pass-btn"),
	testsInput: document.getElementById("tests-input"),
	copyTestsFindCommandBtn: document.getElementById("copy-tests-find-command-btn"),
	testsFindCommandFeedback: document.getElementById("tests-find-command-feedback"),
	createPassBtn: document.getElementById("create-pass-btn"),
	createFeedback: document.getElementById("create-feedback"),
	activePassTitleRow: document.getElementById("active-pass-title-row"),
	activePassStickyBanner: document.getElementById("active-pass-sticky-banner"),
	activePassStickyMain: document.getElementById("active-pass-sticky-main"),
	activePassStickyBranch: document.getElementById("active-pass-sticky-branch"),
	activePassStickyEnvironment: document.getElementById("active-pass-sticky-environment"),
	activePassStickySummary: document.getElementById("active-pass-sticky-summary"),
	emptyActive: document.getElementById("empty-active"),
	activePassContainer: document.getElementById("active-pass-container"),
	copyFailedTestsBtn: document.getElementById("copy-failed-tests-btn"),
	activeCopyFeedback: document.getElementById("active-copy-feedback"),
	activePassSummary: document.getElementById("active-pass-summary"),
	activePassDate: document.getElementById("active-pass-date"),
	activePassBranchInput: document.getElementById("active-pass-branch-input"),
	activePassEnvironmentSelect: document.getElementById("active-pass-environment-select"),
	expandAllBtn: document.getElementById("expand-all-btn"),
	collapseAllBtn: document.getElementById("collapse-all-btn"),
	expandFailedBtn: document.getElementById("expand-failed-btn"),
	testsTree: document.getElementById("tests-tree"),
	historyList: document.getElementById("history-list"),
	historyItemTemplate: document.getElementById("history-item-template"),
	importPassBtn: document.getElementById("import-pass-btn"),
	importPassInput: document.getElementById("import-pass-input"),
	exportAllPassesBtn: document.getElementById("export-all-passes-btn")
};

let state = {
	activePassId: null,
	passes: [],
	treeExpandedByPath: {},
	detailsExpandedByTestId: {},
	scrollTop: 0
};

let scrollSaveTimer = null;
let isRestoringScroll = false;
let suppressTogglePersist = false;

function setNewPassMode(mode) {
	const isScript = mode === "script";
	elements.modeManualBtn.classList.toggle("is-active", !isScript);
	elements.modeScriptBtn.classList.toggle("is-active", isScript);
	elements.modeManualBtn.setAttribute("aria-pressed", String(!isScript));
	elements.modeScriptBtn.setAttribute("aria-pressed", String(isScript));
	elements.headlessScriptOptions.classList.toggle("hidden", !isScript);
	elements.createPassBtn.classList.toggle("hidden", isScript);
	elements.generateScriptBtn.classList.toggle("hidden", !isScript);
	elements.createFeedback.textContent = "";
}

function toggleNewPassPanel(isVisible) {
	if (isVisible) {
		elements.newPassLauncher.classList.add("hidden");
		elements.newPassPanel.classList.remove("hidden");
		elements.testsInput.focus();
		return;
	}

	elements.newPassPanel.classList.add("hidden");
	elements.newPassLauncher.classList.remove("hidden");
	setNewPassMode("manual");
	elements.createFeedback.textContent = "";
}

function uuid() {
	return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function nowIso() {
	return new Date().toISOString();
}

function displayDate(isoString, fallback = "-") {
	if (!isoString) {
		return fallback;
	}

	return new Date(isoString).toLocaleString("fr-FR", {
		hour12: false
	});
}

function normalizeBranchName(value) {
	return String(value || "").trim();
}

function normalizeEnvironment(value) {
	const normalized = String(value || "").trim();
	return ENVIRONMENT_OPTIONS.includes(normalized) ? normalized : "";
}

function getDisplayBranchName(pass) {
	const branchName = normalizeBranchName(pass?.branch);
	return branchName || "Sans branche";
}

function getDisplayEnvironmentName(pass) {
	const environment = normalizeEnvironment(pass?.environment);
	return environment || "Sans environnement";
}

function safeBasename(filePath) {
	const normalized = filePath.replace(/\\/g, "/").trim();
	const parts = normalized.split("/").filter(Boolean);
	return parts[parts.length - 1] || normalized;
}

function splitPath(filePath) {
	const normalized = filePath.replace(/\\/g, "/").trim().replace(/^\.\//, "");
	return normalized.split("/").filter(Boolean);
}

function normalizeResultComment(value) {
	return String(value || "").replace(/\r?\n/g, " ").trim();
}

async function loadState() {
	const stored = await chrome.storage.local.get(STORAGE_KEY);
	const payload = stored[STORAGE_KEY];

	if (payload && typeof payload === "object") {
		let shouldPersistMigration = false;
		const rawPasses = Array.isArray(payload.passes) ? payload.passes : [];
		const normalizedPasses = rawPasses.map((pass) => ({
			...pass,
			tests: Array.isArray(pass?.tests)
				? pass.tests.map((test) => {
					const normalizedComment = normalizeResultComment(test?.resultComment);
					if (normalizedComment !== String(test?.resultComment || "")) {
						shouldPersistMigration = true;
					}
					return {
						...test,
						resultComment: normalizedComment
					};
				})
				: [],
			branch: normalizeBranchName(pass?.branch),
			environment: normalizeEnvironment(pass?.environment),
			treeExpandedByPath:
				pass?.treeExpandedByPath && typeof pass.treeExpandedByPath === "object"
					? pass.treeExpandedByPath
					: {},
			detailsExpandedByTestId:
				pass?.detailsExpandedByTestId && typeof pass.detailsExpandedByTestId === "object"
					? pass.detailsExpandedByTestId
					: {},
			scrollTop: typeof pass?.scrollTop === "number" && Number.isFinite(pass.scrollTop) ? pass.scrollTop : 0
		}));

		state = {
			activePassId: payload.activePassId || null,
			passes: normalizedPasses,
			treeExpandedByPath:
				payload.treeExpandedByPath && typeof payload.treeExpandedByPath === "object"
					? payload.treeExpandedByPath
					: {},
			detailsExpandedByTestId:
				payload.detailsExpandedByTestId && typeof payload.detailsExpandedByTestId === "object"
					? payload.detailsExpandedByTestId
					: {},
			scrollTop: typeof payload.scrollTop === "number" && Number.isFinite(payload.scrollTop) ? payload.scrollTop : 0
		};

		const activePass = normalizedPasses.find((pass) => pass.id === state.activePassId);
		if (activePass) {
			if (!Object.keys(activePass.treeExpandedByPath).length && Object.keys(state.treeExpandedByPath).length) {
				activePass.treeExpandedByPath = { ...state.treeExpandedByPath };
			}
			if (
				!Object.keys(activePass.detailsExpandedByTestId).length &&
				Object.keys(state.detailsExpandedByTestId).length
			) {
				activePass.detailsExpandedByTestId = { ...state.detailsExpandedByTestId };
			}
			state.treeExpandedByPath = { ...activePass.treeExpandedByPath };
			state.detailsExpandedByTestId = { ...activePass.detailsExpandedByTestId };
			if (!activePass.scrollTop && state.scrollTop) {
				activePass.scrollTop = state.scrollTop;
			}
			state.scrollTop =
				typeof activePass.scrollTop === "number" && Number.isFinite(activePass.scrollTop)
					? activePass.scrollTop
					: 0;
		}

		if (shouldPersistMigration) {
			await saveState();
		}
	}
}

async function saveState() {
	await chrome.storage.local.set({
		[STORAGE_KEY]: state
	});
}

async function setActivePass(passId) {
	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (!passId || !targetPass) {
		return;
	}

	targetPass.treeExpandedByPath =
		targetPass.treeExpandedByPath && typeof targetPass.treeExpandedByPath === "object"
			? targetPass.treeExpandedByPath
			: {};
	targetPass.detailsExpandedByTestId =
		targetPass.detailsExpandedByTestId && typeof targetPass.detailsExpandedByTestId === "object"
			? targetPass.detailsExpandedByTestId
			: {};
	targetPass.scrollTop =
		typeof targetPass.scrollTop === "number" && Number.isFinite(targetPass.scrollTop)
			? targetPass.scrollTop
			: 0;

	state.activePassId = passId;
	state.treeExpandedByPath = { ...targetPass.treeExpandedByPath };
	state.detailsExpandedByTestId = { ...targetPass.detailsExpandedByTestId };
	state.scrollTop = targetPass.scrollTop;
	await saveState();
	render();
}

async function deletePass(passId) {
	const passIndex = state.passes.findIndex((pass) => pass.id === passId);
	if (passIndex < 0) {
		return;
	}

	state.passes.splice(passIndex, 1);

	if (state.activePassId === passId) {
		state.activePassId = state.passes[0]?.id || null;
	}

	const nextActivePass = getActivePass();
	state.scrollTop =
		typeof nextActivePass?.scrollTop === "number" && Number.isFinite(nextActivePass.scrollTop)
			? nextActivePass.scrollTop
			: 0;

	await saveState();
	render();
}

function formatDateForFilename(isoString) {
	if (!isoString) {
		return "unknown-date";
	}

	const date = new Date(isoString);
	if (Number.isNaN(date.getTime())) {
		return "unknown-date";
	}

	return date.toISOString().replace(/[:]/g, "-").replace(/\.\d{3}Z$/, "Z");
}

function buildPassExportPayload(pass) {
	return {
		exportedAt: nowIso(),
		pass,
		treeExpandedByPath:
			pass?.treeExpandedByPath && typeof pass.treeExpandedByPath === "object"
				? pass.treeExpandedByPath
				: {},
		detailsExpandedByTestId:
			pass?.detailsExpandedByTestId && typeof pass.detailsExpandedByTestId === "object"
				? pass.detailsExpandedByTestId
				: {},
		scrollTop: typeof pass?.scrollTop === "number" && Number.isFinite(pass.scrollTop) ? pass.scrollTop : 0
	};
}

function downloadPassAsJson(pass) {
	const json = JSON.stringify(buildPassExportPayload(pass), null, 2);
	const blob = new Blob([json], { type: "application/json" });
	const objectUrl = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = objectUrl;
	link.download = `test-suite-report-pass-${formatDateForFilename(pass.createdAt)}.json`;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(objectUrl);
}

const CRC32_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i += 1) {
		let crc = i;
		for (let bit = 0; bit < 8; bit += 1) {
			crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
		}
		table[i] = crc >>> 0;
	}
	return table;
})();

function crc32(bytes) {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i += 1) {
		crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(files) {
	const encoder = new TextEncoder();
	const chunks = [];
	const centralDirectory = [];
	let offset = 0;

	const now = new Date();
	const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
	const dosDate = ((Math.max(now.getFullYear(), 1980) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

	files.forEach((file) => {
		const nameBytes = encoder.encode(file.name);
		const contentBytes = encoder.encode(file.content);
		const crc = crc32(contentBytes);

		const header = new DataView(new ArrayBuffer(30));
		header.setUint32(0, 0x04034b50, true);
		header.setUint16(4, 20, true);
		header.setUint16(6, 0x0800, true);
		header.setUint16(8, 0, true);
		header.setUint16(10, dosTime, true);
		header.setUint16(12, dosDate, true);
		header.setUint32(14, crc, true);
		header.setUint32(18, contentBytes.length, true);
		header.setUint32(22, contentBytes.length, true);
		header.setUint16(26, nameBytes.length, true);
		header.setUint16(28, 0, true);

		chunks.push(new Uint8Array(header.buffer), nameBytes, contentBytes);
		centralDirectory.push({ nameBytes, crc, size: contentBytes.length, offset });
		offset += 30 + nameBytes.length + contentBytes.length;
	});

	const centralChunks = [];
	let centralSize = 0;
	centralDirectory.forEach((entry) => {
		const record = new DataView(new ArrayBuffer(46));
		record.setUint32(0, 0x02014b50, true);
		record.setUint16(4, 20, true);
		record.setUint16(6, 20, true);
		record.setUint16(8, 0x0800, true);
		record.setUint16(10, 0, true);
		record.setUint16(12, dosTime, true);
		record.setUint16(14, dosDate, true);
		record.setUint32(16, entry.crc, true);
		record.setUint32(20, entry.size, true);
		record.setUint32(24, entry.size, true);
		record.setUint16(28, entry.nameBytes.length, true);
		record.setUint32(42, entry.offset, true);
		centralChunks.push(new Uint8Array(record.buffer), entry.nameBytes);
		centralSize += 46 + entry.nameBytes.length;
	});

	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x06054b50, true);
	end.setUint16(8, centralDirectory.length, true);
	end.setUint16(10, centralDirectory.length, true);
	end.setUint32(12, centralSize, true);
	end.setUint32(16, offset, true);

	return new Blob([...chunks, ...centralChunks, new Uint8Array(end.buffer)], { type: "application/zip" });
}

function downloadAllPassesAsZip() {
	if (!state.passes.length) {
		setActiveFeedback("Aucune passe à exporter.");
		return;
	}

	const usedNames = new Set();
	const files = state.passes.map((pass) => {
		const baseName = `test-suite-report-pass-${formatDateForFilename(pass.createdAt)}`;
		let fileName = `${baseName}.json`;
		let suffix = 2;
		while (usedNames.has(fileName)) {
			fileName = `${baseName}-${suffix}.json`;
			suffix += 1;
		}
		usedNames.add(fileName);

		return {
			name: fileName,
			content: JSON.stringify(buildPassExportPayload(pass), null, 2)
		};
	});

	const blob = buildZipArchive(files);
	const objectUrl = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = objectUrl;
	link.download = `test-suite-report-passes-${formatDateForFilename(nowIso())}.zip`;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(objectUrl);
	setActiveFeedback(`Export ZIP téléchargé (${files.length} passe(s)).`);
}

async function readFileAsText(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result || ""));
		reader.onerror = () => reject(new Error("file_read_failed"));
		reader.readAsText(file);
	});
}

function normalizeImportedTest(rawTest, index) {
	const filePath = String(rawTest?.filePath || rawTest?.id || "").trim();
	if (!filePath) {
		return null;
	}

	const status = STATUS_OPTIONS.includes(rawTest?.status) ? rawTest.status : null;
	const legacyImages = rawTest?.resultImageDataUrl ? [rawTest.resultImageDataUrl] : [];
	const resultImages = Array.isArray(rawTest?.resultImages)
		? rawTest.resultImages.filter((image) => typeof image === "string" && image.trim())
		: legacyImages;

	return {
		id: `${filePath}::${index}-${uuid()}`,
		filePath,
		testName: String(rawTest?.testName || safeBasename(filePath)).trim() || safeBasename(filePath),
		status,
		statusUpdatedAt: typeof rawTest?.statusUpdatedAt === "string" ? rawTest.statusUpdatedAt : null,
		resultComment: normalizeResultComment(rawTest?.resultComment),
		resultImages
	};
}

function normalizeImportedPass(payload) {
	const sourcePass = payload?.pass && typeof payload.pass === "object" ? payload.pass : payload;
	if (!sourcePass || !Array.isArray(sourcePass.tests)) {
		throw new Error("invalid_import_format");
	}

	const tests = sourcePass.tests.map((test, index) => normalizeImportedTest(test, index)).filter(Boolean);
	if (!tests.length) {
		throw new Error("invalid_import_tests");
	}

	const importedTreeExpandedByPath =
		payload?.treeExpandedByPath && typeof payload.treeExpandedByPath === "object"
			? payload.treeExpandedByPath
			: null;
	const importedDetailsExpandedByTestId =
		payload?.detailsExpandedByTestId && typeof payload.detailsExpandedByTestId === "object"
			? payload.detailsExpandedByTestId
			: sourcePass?.detailsExpandedByTestId && typeof sourcePass.detailsExpandedByTestId === "object"
				? sourcePass.detailsExpandedByTestId
				: null;
	const importedScrollTop =
		typeof payload?.scrollTop === "number" && Number.isFinite(payload.scrollTop)
			? payload.scrollTop
			: typeof sourcePass?.scrollTop === "number" && Number.isFinite(sourcePass.scrollTop)
				? sourcePass.scrollTop
				: 0;

	return {
		pass: {
			id: uuid(),
			createdAt: nowIso(),
			branch: normalizeBranchName(sourcePass?.branch),
			environment: normalizeEnvironment(sourcePass?.environment),
			tests,
			treeExpandedByPath: importedTreeExpandedByPath || {},
			detailsExpandedByTestId: importedDetailsExpandedByTestId || {},
			scrollTop: importedScrollTop
		},
		treeExpandedByPath: importedTreeExpandedByPath,
		detailsExpandedByTestId: importedDetailsExpandedByTestId,
		scrollTop: importedScrollTop
	};
}

async function importPassFromJsonFile(file) {
	if (!file) {
		return;
	}

	const text = await readFileAsText(file);
	let payload;

	try {
		payload = JSON.parse(text);
	} catch {
		throw new Error("invalid_json");
	}

	const importedPayload = normalizeImportedPass(payload);
	state.passes.unshift(importedPayload.pass);
	state.activePassId = importedPayload.pass.id;
	state.treeExpandedByPath = { ...importedPayload.pass.treeExpandedByPath };
	state.detailsExpandedByTestId = { ...importedPayload.pass.detailsExpandedByTestId };
	state.scrollTop = importedPayload.pass.scrollTop;

	await saveState();
	render();
	setActiveFeedback(`Passe importee (${importedPayload.pass.tests.length} test(s)).`);
}

function getActivePass() {
	return state.passes.find((pass) => pass.id === state.activePassId) || null;
}

function parseFilesInput(rawInput) {
	const lines = rawInput
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

	const unique = [...new Set(lines)];
	return unique.map((filePath) => ({
		id: filePath,
		filePath,
		testName: safeBasename(filePath),
		status: null,
		statusUpdatedAt: null,
		resultComment: "",
		resultImages: []
	}));
}

async function createPass() {
	const tests = parseFilesInput(elements.testsInput.value || "");

	if (!tests.length) {
		elements.createFeedback.textContent = "Ajoute au moins un fichier de test.";
		return;
	}

	const pass = {
		id: uuid(),
		createdAt: nowIso(),
		branch: "",
		environment: "",
		tests,
		treeExpandedByPath: {},
		detailsExpandedByTestId: {},
		scrollTop: 0
	};

	state.passes.unshift(pass);
	state.activePassId = pass.id;
	state.treeExpandedByPath = {};
	state.detailsExpandedByTestId = {};
	state.scrollTop = 0;

	await saveState();
	render();

	elements.createFeedback.textContent = `Passe creee (${tests.length} tests).`;
	elements.testsInput.value = "";
	toggleNewPassPanel(false);
}

async function updateActivePassBranch(branchName) {
	const activePass = getActivePass();
	if (!activePass) {
		return;
	}

	activePass.branch = normalizeBranchName(branchName);
	await saveState();
	renderHistory();
}

async function updateActivePassEnvironment(environment) {
	const activePass = getActivePass();
	if (!activePass) {
		return;
	}

	activePass.environment = normalizeEnvironment(environment);
	await saveState();
	renderHistory();
}

function cancelNewPassCreation() {
	elements.testsInput.value = "";
	elements.testsFindCommandFeedback.textContent = "";
	toggleNewPassPanel(false);
}

async function copyTestsFindCommand() {
	await copyTextToClipboard(TEST_FILES_FIND_COMMAND);
	elements.testsFindCommandFeedback.textContent = "Commande copiee.";
}

function toSpecPath(filePath) {
	const normalized = String(filePath || "").replace(/\\/g, "/").trim().replace(/^\.\//, "");
	if (!normalized || normalized.startsWith("src/")) {
		return normalized;
	}

	return `src/e2e/${normalized}`;
}

function buildHeadlessRunScript(filePaths, appUrl, apiUrl) {
	const specsLiteral = filePaths.map((filePath) => `\t${JSON.stringify(filePath)}`).join(",\n");

	return `// Script genere par l'extension "Test suite report".
// Usage : place ce fichier a la racine du projet (apps/client-e2e) puis lance "node ${HEADLESS_SCRIPT_FILE_NAME}".
// BASE_URL et ENV_OVERRIDES sont figes a la generation du script :
//   - BASE_URL est transmis comme baseUrl (et via CYPRESS_baseUrl / CYPRESS_BASE_URL
//     pour contrer le preset Nx qui recalcule baseUrl depuis le nom du projet).
//   - ENV_OVERRIDES est transmis via l'option "env" de cypress.run(), prioritaire sur cypress.env.json.
// Prerequis : cypress installe dans le projet (devDependency).
// Resultat : ${HEADLESS_RESULT_FILE_NAME}, importable dans l'extension via le bouton "Importer".

const cypress = require("cypress");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const SPECS = [
${specsLiteral}
];

const BASE_URL = ${JSON.stringify(appUrl)};
const ENV_OVERRIDES = {
	url: ${JSON.stringify(appUrl)},
	apiUrl: ${JSON.stringify(apiUrl)}
};

function getCurrentBranch() {
	try {
		return execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf8" }).trim();
	} catch (error) {
		console.warn("Impossible de recuperer la branche git:", error.message);
		return "";
	}
}

async function main() {
	const branch = getCurrentBranch();

	console.log("Lancement de " + SPECS.length + " spec(s) en headless...");
	console.log("baseUrl: " + BASE_URL);
	console.log("env forcees: url=" + ENV_OVERRIDES.url + ", apiUrl=" + ENV_OVERRIDES.apiUrl);

	// CYPRESS_baseUrl : variable standard lue par Cypress (prioritaire sur le configFile).
	// CYPRESS_BASE_URL : convention lue par le preset Nx (nxE2EPreset) qui, sinon,
	// recalcule baseUrl (ex: http://localhost:5000) et ecrase la valeur passee a cypress.run().
	process.env.CYPRESS_baseUrl = BASE_URL;
	process.env.CYPRESS_BASE_URL = BASE_URL;

	// La doc du module API attend un objet de config PLAT (config: { baseUrl }).
	// L'option env est prioritaire sur cypress.env.json.
	const results = await cypress.run({
		headless: true,
		spec: SPECS.join(","),
		config: { baseUrl: BASE_URL },
		env: ENV_OVERRIDES
	});

	if (results.status === "failed") {
		console.error("Cypress n'a pas pu s'executer:", results.message);
		process.exit(1);
	}

	const resolvedBaseUrl = results.config && results.config.baseUrl;
	console.log("baseUrl resolu par Cypress: " + (resolvedBaseUrl || "(inconnu)"));
	if (resolvedBaseUrl && resolvedBaseUrl !== BASE_URL) {
		console.warn(
			"ATTENTION: Cypress a resolu " + resolvedBaseUrl + " au lieu de " + BASE_URL + ". " +
			"Le cypress.config du projet ecrase probablement baseUrl (setupNodeEvents ?)."
		);
	}

	const now = new Date().toISOString();
	const tests = results.runs.map((run) => {
		const failedTests = run.tests.filter((t) => t.state === "failed");
		const pendingCount = run.tests.filter((t) => t.state === "pending").length;
		const hasFailure = failedTests.length > 0 || run.stats.failures > 0;
		const onlyPending = run.tests.length > 0 && pendingCount === run.tests.length;

		let status = "succes";
		if (hasFailure) {
			status = "echec";
		} else if (onlyPending) {
			status = "ignore";
		}

		const comments = [];
		failedTests.forEach((t) => {
			comments.push(t.title.join(" > "));
		});
		if (pendingCount > 0 && !hasFailure) {
			comments.push(pendingCount + " test(s) en attente");
		}

		return {
			filePath: String(run.spec.relative || "").replace(/\\\\/g, "/"),
			testName: run.spec.name,
			status,
			statusUpdatedAt: now,
			resultComment: comments.join(" | "),
			resultImages: []
		};
	});

	const payload = {
		pass: {
			branch,
			tests
		}
	};

	const outputPath = path.resolve("${HEADLESS_RESULT_FILE_NAME}");
	fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2));
	console.log("Termine. Importe ce fichier dans l'extension : " + outputPath);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
`;
}

function downloadHeadlessRunScript() {
	const filePaths = parseFilesInput(elements.testsInput.value || "").map((test) => toSpecPath(test.filePath));

	if (!filePaths.length) {
		elements.createFeedback.textContent = "Ajoute au moins un fichier de test.";
		return;
	}

	const appUrl = elements.scriptUrlSelect.value;
	const apiUrl = elements.scriptApiUrlSelect.value;
	const script = buildHeadlessRunScript(filePaths, appUrl, apiUrl);
	const blob = new Blob([script], { type: "text/javascript" });
	const objectUrl = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = objectUrl;
	link.download = HEADLESS_SCRIPT_FILE_NAME;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(objectUrl);

	elements.createFeedback.textContent =
		`Script ${HEADLESS_SCRIPT_FILE_NAME} telecharge (${filePaths.length} spec(s)). ` +
		`Place-le a la racine du projet puis lance "node ${HEADLESS_SCRIPT_FILE_NAME}".`;
}

function setActiveFeedback(message) {
	elements.activeCopyFeedback.textContent = message;
}

async function updateTestStatus(passId, testId, newStatus) {
	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (!targetPass) {
		return;
	}

	const targetTest = targetPass.tests.find((test) => test.id === testId);
	if (!targetTest) {
		return;
	}

	targetTest.status = newStatus;
	targetTest.statusUpdatedAt = nowIso();

	await saveState();
	render();
}

async function resetTestStatus(passId, testId) {
	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (!targetPass) {
		return;
	}

	const targetTest = targetPass.tests.find((test) => test.id === testId);
	if (!targetTest) {
		return;
	}

	targetTest.status = null;
	targetTest.statusUpdatedAt = null;

	await saveState();
	render();
}

async function updateTestResultDetails(passId, testId, comment, images) {
	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (!targetPass) {
		return;
	}

	const targetTest = targetPass.tests.find((test) => test.id === testId);
	if (!targetTest) {
		return;
	}

	targetTest.resultComment = normalizeResultComment(comment);
	targetTest.resultImages = images;

	// Backward compatibility cleanup after migration to resultImages array.
	if ("resultImageDataUrl" in targetTest) {
		delete targetTest.resultImageDataUrl;
	}

	await saveState();
}

function readImageAsDataUrl(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result);
		reader.onerror = () => reject(new Error("image_read_failed"));
		reader.readAsDataURL(file);
	});
}

async function extractImagesFromClipboardEvent(event) {
	const items = [...(event.clipboardData?.items || [])];
	const imageItems = items.filter((item) => item.type && item.type.startsWith("image/"));
	if (!imageItems.length) {
		return null;
	}

	const files = imageItems.map((item) => item.getAsFile()).filter(Boolean);
	if (!files.length) {
		return null;
	}

	return Promise.all(files.map((file) => readImageAsDataUrl(file)));
}

async function copyTextToClipboard(text) {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(text);
		return;
	}

	const helper = document.createElement("textarea");
	helper.value = text;
	helper.setAttribute("readonly", "true");
	helper.style.position = "fixed";
	helper.style.opacity = "0";
	document.body.appendChild(helper);
	helper.select();

	const copied = document.execCommand("copy");
	document.body.removeChild(helper);

	if (!copied) {
		throw new Error("copy_failed");
	}
}

function createCopyButton(testName) {
	const button = document.createElement("button");
	button.type = "button";
	button.className = "copy-icon-btn";
	button.textContent = "📋";
	button.title = `Copier ${testName}`;
	button.setAttribute("aria-label", `Copier ${testName}`);

	button.addEventListener("click", async () => {
		try {
			await copyTextToClipboard(testName);
			setActiveFeedback(`${testName} copie.`);
		} catch (error) {
			console.error(error);
			setActiveFeedback("Impossible de copier le nom du test.");
		}
	});

	return button;
}

async function copyFailedTestsList() {
	const activePass = getActivePass();

	if (!activePass) {
		setActiveFeedback("Aucune passe active.");
		return;
	}

	const failedTests = activePass.tests
		.filter((test) => test.status === "echec")
		.map((test) => test.filePath);

	if (!failedTests.length) {
		setActiveFeedback("Aucun test en echec a copier.");
		return;
	}

	await copyTextToClipboard(failedTests.join("\n"));
	setActiveFeedback(`${failedTests.length} test(s) en echec copié(s).`);
}

function createTreeRoot() {
	return {
		children: new Map(),
		tests: []
	};
}

function addTestToTree(root, test) {
	const parts = splitPath(test.filePath);
	const directories = parts.slice(0, -1);

	let current = root;
	directories.forEach((directoryName) => {
		if (!current.children.has(directoryName)) {
			current.children.set(directoryName, createTreeRoot());
		}
		current = current.children.get(directoryName);
	});

	current.tests.push(test);
}

function directoryKey(parentPath, directoryName) {
	return parentPath ? `${parentPath}/${directoryName}` : directoryName;
}

function collectNodeStatusCounts(node) {
	const counts = {
		nonTeste: 0,
		ignore: 0,
		succes: 0,
		echec: 0
	};

	node.tests.forEach((test) => {
		if (!test.status) {
			counts.nonTeste += 1;
		}
		if (test.status === "ignore") {
			counts.ignore += 1;
		}
		if (test.status === "succes") {
			counts.succes += 1;
		}
		if (test.status === "echec") {
			counts.echec += 1;
		}
	});

	node.children.forEach((childNode) => {
		const childCounts = collectNodeStatusCounts(childNode);
		counts.nonTeste += childCounts.nonTeste;
		counts.ignore += childCounts.ignore;
		counts.succes += childCounts.succes;
		counts.echec += childCounts.echec;
	});

	return counts;
}

function collectTestsStatusCounts(tests) {
	const counts = {
		nonTeste: 0,
		ignore: 0,
		succes: 0,
		echec: 0
	};

	tests.forEach((test) => {
		if (!test.status) {
			counts.nonTeste += 1;
			return;
		}

		if (test.status === "ignore") {
			counts.ignore += 1;
		}
		if (test.status === "succes") {
			counts.succes += 1;
		}
		if (test.status === "echec") {
			counts.echec += 1;
		}
	});

	return counts;
}

function buildSummaryMetrics(counts) {
	return [
		{ icon: "⌛", value: counts.nonTeste, label: "Non testé" },
		{ icon: "⚪", value: counts.ignore, label: "Ignoré" },
		{ icon: "🟢", value: counts.succes, label: "Succès" },
		{ icon: "🔴", value: counts.echec, label: "Échec" }
	];
}

function renderSummaryItems(container, counts, preventToggle = false) {
	container.innerHTML = "";

	buildSummaryMetrics(counts).forEach((metric) => {
		const item = document.createElement("span");
		item.className = "dir-summary-item";
		item.textContent = `${metric.icon} ${metric.value}`;
		item.title = `${metric.label}: ${metric.value}`;
		item.setAttribute("aria-label", `${metric.label}: ${metric.value}`);

		if (preventToggle) {
			item.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
			});
		}

		container.appendChild(item);
	});
}

function formatPercent(count, total) {
	if (!total) {
		return "0%";
	}

	return `${Math.round((count / total) * 100)}%`;
}

function buildActivePassSummaryMetrics(tests) {
	const total = tests.length;
	const counts = collectTestsStatusCounts(tests);
	const testedTotal = Math.max(0, total - counts.nonTeste - counts.ignore);

	return {
		total,
		metrics: [
			{
				text: `⌛ ${counts.nonTeste} (${formatPercent(counts.nonTeste, total)})`,
				label: `Non testé: ${counts.nonTeste} (${formatPercent(counts.nonTeste, total)})`
			},
			{
				text: `⚪ ${counts.ignore} (${formatPercent(counts.ignore, total)})`,
				label: `Ignoré: ${counts.ignore} (${formatPercent(counts.ignore, total)})`
			},
			{
				text: `Total testés : ${testedTotal}`,
				label: `Total testés: ${testedTotal} (total - en attente - ignorés)`
			},
			{
				text: `🟢 ${counts.succes} (${formatPercent(counts.succes, testedTotal)})`,
				label: `Succès: ${counts.succes} (${formatPercent(counts.succes, testedTotal)}) sur total testés`
			},
			{
				text: `🔴 ${counts.echec} (${formatPercent(counts.echec, testedTotal)})`,
				label: `Échec: ${counts.echec} (${formatPercent(counts.echec, testedTotal)}) sur total testés`
			}
		]
	};
}

function renderActivePassSummaryInto(container, tests) {
	const summaryData = buildActivePassSummaryMetrics(tests);
	container.innerHTML = "";

	const totalItem = document.createElement("span");
	totalItem.className = "active-summary-total";
	totalItem.textContent = `Total : ${summaryData.total}`;
	container.appendChild(totalItem);

	summaryData.metrics.forEach((metric) => {
		const item = document.createElement("span");
		item.className = "active-summary-item";
		item.textContent = metric.text;
		item.title = metric.label;
		item.setAttribute("aria-label", metric.label);
		container.appendChild(item);
	});
}

function renderActivePassSummary(tests) {
	renderActivePassSummaryInto(elements.activePassSummary, tests);
}

function createDirectorySummary(counts) {
	const summary = document.createElement("span");
	summary.className = "dir-summary";
	renderSummaryItems(summary, counts, true);

	return summary;
}

function createTestItem(test, passId) {
	const item = document.createElement("div");
	item.className = "test-item";

	const header = document.createElement("div");
	header.className = "test-item-header";

	const nameCell = document.createElement("button");
	nameCell.type = "button";
	nameCell.className = "test-item-name";
	nameCell.textContent = test.testName;
	nameCell.title = "Informations complémentaires";
	nameCell.setAttribute("aria-label", `Informations complémentaires pour ${test.testName}`);
	if (test.status === "echec") {
		nameCell.classList.add("is-error");
	}

	const dateCell = document.createElement("div");
	dateCell.className = "test-item-date";
	dateCell.textContent = displayDate(test.statusUpdatedAt, "");

	const statusCell = document.createElement("div");
	statusCell.className = "test-item-status";
	statusCell.appendChild(createStatusButtons(test, passId));

	const copyCell = document.createElement("div");
	copyCell.className = "test-item-copy";
	copyCell.appendChild(createCopyButton(test.testName));

	const details = document.createElement("details");
	details.className = "test-details";
	details.dataset.testId = test.id;

	const detailsSummary = document.createElement("summary");
	detailsSummary.className = "test-details-summary-hidden";
	detailsSummary.textContent = "Details";
	detailsSummary.setAttribute("aria-hidden", "true");
	details.appendChild(detailsSummary);

	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (targetPass) {
		targetPass.detailsExpandedByTestId =
			targetPass.detailsExpandedByTestId && typeof targetPass.detailsExpandedByTestId === "object"
				? targetPass.detailsExpandedByTestId
				: {};
	}
	details.open = Boolean(targetPass?.detailsExpandedByTestId?.[test.id]);
	nameCell.setAttribute("aria-expanded", String(details.open));

	const detailsContent = document.createElement("div");
	detailsContent.className = "test-details-content";

	const commentInput = document.createElement("input");
	commentInput.className = "test-details-comment";
	commentInput.type = "text";
	commentInput.placeholder = "Commentaire du resultat (optionnel)";
	commentInput.value = normalizeResultComment(test.resultComment);

	const imagePreviewWrap = document.createElement("div");
	imagePreviewWrap.className = "test-details-image-wrap";

	const previewModal = document.createElement("div");
	previewModal.className = "image-preview-modal hidden";

	const previewModalImage = document.createElement("img");
	previewModalImage.className = "image-preview-modal-image";

	const closePreviewBtn = document.createElement("button");
	closePreviewBtn.type = "button";
	closePreviewBtn.className = "image-preview-modal-close";
	closePreviewBtn.textContent = "✕";
	closePreviewBtn.title = "Fermer l'aperçu";
	closePreviewBtn.setAttribute("aria-label", "Fermer l'aperçu");

	const legacyImage = test.resultImageDataUrl ? [test.resultImageDataUrl] : [];
	let images = Array.isArray(test.resultImages) ? [...test.resultImages] : legacyImage;

	function hasDetailsContent() {
		return Boolean((commentInput.value || "").trim() || images.length);
	}

	function syncDetailsVisibility() {
		const hasContent = hasDetailsContent();

		if (hasContent) {
			details.classList.remove("hidden");
			return;
		}

		if (details.open) {
			details.classList.remove("hidden");
			return;
		}

		details.classList.add("hidden");
	}

	function renderImagePreview() {
		imagePreviewWrap.innerHTML = "";

		if (!images.length) {
			imagePreviewWrap.classList.add("hidden");
			syncDetailsVisibility();
			return;
		}

		imagePreviewWrap.classList.remove("hidden");

		images.forEach((imageDataUrl, index) => {
			const imageItem = document.createElement("div");
			imageItem.className = "test-details-image-item";

			const imagePreview = document.createElement("img");
			imagePreview.className = "test-details-image";
			imagePreview.src = imageDataUrl;
			imagePreview.title = "Agrandir";
			imagePreview.setAttribute("aria-label", "Agrandir l'image");

			imagePreview.addEventListener("click", () => {
				previewModalImage.src = imageDataUrl;
				previewModal.classList.remove("hidden");
			});

			const removeImageBtn = document.createElement("button");
			removeImageBtn.type = "button";
			removeImageBtn.className = "test-details-image-remove";
			removeImageBtn.textContent = "✕";
			removeImageBtn.title = "Supprimer l'image";
			removeImageBtn.setAttribute("aria-label", "Supprimer l'image");
			removeImageBtn.addEventListener("click", () => {
				images.splice(index, 1);
				renderImagePreview();
				detailsFeedback.textContent = "Image retiree.";
				scheduleDetailsSave();
			});

			imageItem.appendChild(imagePreview);
			imageItem.appendChild(removeImageBtn);
			imagePreviewWrap.appendChild(imageItem);
		});

		syncDetailsVisibility();
	}

	renderImagePreview();

	const detailsFeedback = document.createElement("span");
	detailsFeedback.className = "feedback";

	let saveTimer = null;

	function scheduleDetailsSave() {
		if (saveTimer) {
			clearTimeout(saveTimer);
		}

		saveTimer = setTimeout(() => {
			updateTestResultDetails(passId, test.id, commentInput.value, images)
				.then(() => {
					detailsFeedback.textContent = "Infos enregistrées.";
				})
				.catch((error) => {
					console.error(error);
					detailsFeedback.textContent = "Impossible d'enregistrer les infos.";
				});
		}, 300);
	}

	const handlePasteImage = async (event) => {
		const pastedImages = await extractImagesFromClipboardEvent(event);
		if (!pastedImages || !pastedImages.length) {
			return;
		}

		event.preventDefault();
		images = [...images, ...pastedImages];
		renderImagePreview();
		detailsFeedback.textContent = `${pastedImages.length} image(s) collee(s).`;
		scheduleDetailsSave();
	};

	commentInput.addEventListener("input", () => {
		syncDetailsVisibility();
		scheduleDetailsSave();
	});

	commentInput.addEventListener("paste", (event) => {
		handlePasteImage(event).catch((error) => {
			console.error(error);
			detailsFeedback.textContent = "Impossible de coller l'image.";
		});
	});

	detailsContent.appendChild(commentInput);
	detailsContent.appendChild(imagePreviewWrap);
	detailsContent.appendChild(detailsFeedback);
	details.appendChild(detailsContent);

	previewModal.appendChild(previewModalImage);
	previewModal.appendChild(closePreviewBtn);
	details.appendChild(previewModal);

	closePreviewBtn.addEventListener("click", () => {
		previewModal.classList.add("hidden");
		previewModalImage.removeAttribute("src");
	});

	previewModal.addEventListener("click", (event) => {
		if (event.target === previewModal) {
			previewModal.classList.add("hidden");
			previewModalImage.removeAttribute("src");
		}
	});

	details.addEventListener("toggle", () => {
		nameCell.setAttribute("aria-expanded", String(details.open));

		if (targetPass && !suppressTogglePersist) {
			targetPass.detailsExpandedByTestId = {
				...(targetPass.detailsExpandedByTestId || {}),
				[test.id]: details.open
			};

			if (state.activePassId === passId) {
				state.detailsExpandedByTestId = { ...targetPass.detailsExpandedByTestId };
			}

			saveState().catch((error) => {
				console.error(error);
			});
		}

		syncDetailsVisibility();
	});

	nameCell.addEventListener("click", () => {
		if (details.classList.contains("hidden")) {
			details.classList.remove("hidden");
		}
		details.open = !details.open;
		syncDetailsVisibility();
	});

	syncDetailsVisibility();

	header.appendChild(nameCell);
	header.appendChild(dateCell);
	header.appendChild(statusCell);
	header.appendChild(copyCell);

	item.appendChild(header);
	item.appendChild(details);

	return item;
}

function renderTreeLevel(node, container, passId, treeExpandedByPath, parentPath = "") {
	const sortedDirectoryNames = [...node.children.keys()].sort((a, b) =>
		a.localeCompare(b, "fr", { sensitivity: "base" })
	);

	sortedDirectoryNames.forEach((directoryName) => {
		const key = directoryKey(parentPath, directoryName);
		const childNode = node.children.get(directoryName);
		const childCounts = collectNodeStatusCounts(childNode);
		const section = document.createElement("details");
		section.className = "dir-section";
		section.dataset.dirKey = key;
		section.open = treeExpandedByPath[key] !== false;

		const title = document.createElement("summary");
		title.className = "dir-title";

		const titleLeft = document.createElement("span");
		titleLeft.className = "dir-title-left";

		const titleName = document.createElement("span");
		titleName.className = "dir-title-name";
		titleName.textContent = directoryName;
		if (childCounts.echec > 0) {
			titleName.classList.add("has-error");
		}
		titleLeft.appendChild(titleName);

		title.appendChild(titleLeft);

		if (!parentPath) {
			title.appendChild(createDirectorySummary(childCounts));
		}

		const childrenContainer = document.createElement("div");
		childrenContainer.className = "dir-children";

		section.appendChild(title);
		section.appendChild(childrenContainer);
		container.appendChild(section);

		section.addEventListener("toggle", () => {
			if (suppressTogglePersist) {
				return;
			}

			treeExpandedByPath[key] = section.open;

			const targetPass = state.passes.find((pass) => pass.id === passId);
			if (targetPass) {
				targetPass.treeExpandedByPath = {
					...(targetPass.treeExpandedByPath || {}),
					[key]: section.open
				};

				if (state.activePassId === passId) {
					state.treeExpandedByPath = { ...targetPass.treeExpandedByPath };
				}
			}

			saveState().catch((error) => {
				console.error(error);
			});
		});

		renderTreeLevel(childNode, childrenContainer, passId, treeExpandedByPath, key);
	});

	const sortedTests = [...node.tests].sort((a, b) =>
		a.testName.localeCompare(b.testName, "fr", { sensitivity: "base" })
	);

	sortedTests.forEach((test) => {
		container.appendChild(createTestItem(test, passId));
	});
}

function renderActivePassTree(activePass) {
	const sortedTests = [...activePass.tests].sort((a, b) =>
		a.filePath.localeCompare(b.filePath, "fr", { sensitivity: "base" })
	);

	activePass.treeExpandedByPath =
		activePass.treeExpandedByPath && typeof activePass.treeExpandedByPath === "object"
			? activePass.treeExpandedByPath
			: {};
	activePass.detailsExpandedByTestId =
		activePass.detailsExpandedByTestId && typeof activePass.detailsExpandedByTestId === "object"
			? activePass.detailsExpandedByTestId
			: {};
	activePass.scrollTop =
		typeof activePass.scrollTop === "number" && Number.isFinite(activePass.scrollTop)
			? activePass.scrollTop
			: 0;
	state.treeExpandedByPath = { ...activePass.treeExpandedByPath };
	state.detailsExpandedByTestId = { ...activePass.detailsExpandedByTestId };
	state.scrollTop = activePass.scrollTop;

	const root = createTreeRoot();
	sortedTests.forEach((test) => addTestToTree(root, test));

	elements.testsTree.innerHTML = "";
	renderTreeLevel(root, elements.testsTree, activePass.id, activePass.treeExpandedByPath);
}

function createStatusButtons(test, passId) {
	const group = document.createElement("div");
	group.className = "status-toggle-group";

	if (test.status) {
		const resetButton = document.createElement("button");
		resetButton.type = "button";
		resetButton.className = "status-reset-btn";
		resetButton.textContent = "✕";
		resetButton.title = "Non testé";
		resetButton.setAttribute("aria-label", "Non testé");
		resetButton.addEventListener("click", async () => {
			await resetTestStatus(passId, test.id);
		});
		group.appendChild(resetButton);
	}

	STATUS_OPTIONS.forEach((status) => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = `status-toggle-btn status-${status}`;
		button.textContent = STATUS_ICONS[status];
		button.title = STATUS_TITLES[status];
		button.setAttribute("aria-label", STATUS_TITLES[status]);
		button.setAttribute("aria-pressed", String(test.status === status));

		if (test.status === status) {
			button.classList.add("is-active");
		}

		button.addEventListener("click", async () => {
			await updateTestStatus(passId, test.id, status);
		});

		group.appendChild(button);
	});

	return group;
}

function setAllExpanded(expanded) {
	const activePass = getActivePass();
	if (!activePass) {
		return;
	}

	const nextTreeExpanded = {};
	elements.testsTree.querySelectorAll("details.dir-section").forEach((section) => {
		section.open = expanded;
		if (section.dataset.dirKey) {
			nextTreeExpanded[section.dataset.dirKey] = expanded;
		}
	});

	const nextDetailsExpanded = { ...(activePass.detailsExpandedByTestId || {}) };
	elements.testsTree.querySelectorAll("details.test-details").forEach((details) => {
		if (expanded) {
			details.classList.remove("hidden");
		}
		details.open = expanded;
		if (details.dataset.testId) {
			nextDetailsExpanded[details.dataset.testId] = expanded;
		}
	});

	activePass.treeExpandedByPath = nextTreeExpanded;
	activePass.detailsExpandedByTestId = nextDetailsExpanded;
	state.treeExpandedByPath = { ...nextTreeExpanded };
	state.detailsExpandedByTestId = { ...nextDetailsExpanded };

	suppressTogglePersist = true;
	setTimeout(() => {
		suppressTogglePersist = false;
	}, 0);

	saveState().catch((error) => {
		console.error(error);
	});
}

function findTestDetailsElementById(testId) {
	const detailsList = elements.testsTree.querySelectorAll("details.test-details");
	for (const details of detailsList) {
		if (details.dataset.testId === testId) {
			return details;
		}
	}

	return null;
}

function expandPathsForTest(activePass, test) {
	const nextTreeExpanded = { ...(activePass.treeExpandedByPath || {}) };
	let parentPath = "";
	splitPath(test.filePath)
		.slice(0, -1)
		.forEach((directoryName) => {
			parentPath = directoryKey(parentPath, directoryName);
			nextTreeExpanded[parentPath] = true;
		});

	activePass.treeExpandedByPath = nextTreeExpanded;
	state.treeExpandedByPath = { ...nextTreeExpanded };

	const nextDetailsExpanded = { ...(activePass.detailsExpandedByTestId || {}) };
	nextDetailsExpanded[test.id] = true;
	activePass.detailsExpandedByTestId = nextDetailsExpanded;
	state.detailsExpandedByTestId = { ...nextDetailsExpanded };
}

async function loadPassAndScrollToTest(passId, testId) {
	const targetPass = state.passes.find((pass) => pass.id === passId);
	if (!targetPass) {
		setActiveFeedback("Passe introuvable.");
		return;
	}

	const targetTest = targetPass.tests.find((test) => test.id === testId);
	if (!targetTest) {
		setActiveFeedback("Test introuvable dans la passe.");
		return;
	}

	if (state.activePassId !== passId) {
		await setActivePass(passId);
	}

	const activePass = getActivePass();
	if (!activePass) {
		setActiveFeedback("Aucune passe active.");
		return;
	}

	expandPathsForTest(activePass, targetTest);
	await saveState();
	render();

	const targetDetails = findTestDetailsElementById(targetTest.id);
	if (!targetDetails) {
		setActiveFeedback("Impossible de localiser ce test dans la passe active.");
		return;
	}

	targetDetails.classList.remove("hidden");
	targetDetails.open = true;
	const targetItem = targetDetails.closest(".test-item");
	if (targetItem) {
		targetItem.scrollIntoView({ behavior: "smooth", block: "center" });
	}

	setActiveFeedback(`Passe chargée et test ciblé: ${safeBasename(targetTest.filePath)}.`);
}

function expandFailedOnly() {
	const activePass = getActivePass();
	if (!activePass) {
		return;
	}

	const failedTests = activePass.tests.filter((test) => test.status === "echec");
	const failedTestIds = new Set(failedTests.map((test) => test.id));
	const expandedDirKeys = new Set();

	failedTests.forEach((test) => {
		const directories = splitPath(test.filePath).slice(0, -1);
		let parentPath = "";
		directories.forEach((directoryName) => {
			parentPath = directoryKey(parentPath, directoryName);
			expandedDirKeys.add(parentPath);
		});
	});

	const nextTreeExpanded = {};
	elements.testsTree.querySelectorAll("details.dir-section").forEach((section) => {
		const dirKey = section.dataset.dirKey || "";
		const shouldOpen = expandedDirKeys.has(dirKey);
		section.open = shouldOpen;
		if (dirKey) {
			nextTreeExpanded[dirKey] = shouldOpen;
		}
	});

	const nextDetailsExpanded = { ...(activePass.detailsExpandedByTestId || {}) };
	elements.testsTree.querySelectorAll("details.test-details").forEach((details) => {
		const testId = details.dataset.testId || "";
		const shouldOpen = failedTestIds.has(testId);
		if (shouldOpen) {
			details.classList.remove("hidden");
		}
		details.open = shouldOpen;
		if (testId) {
			nextDetailsExpanded[testId] = shouldOpen;
		}
	});

	activePass.treeExpandedByPath = nextTreeExpanded;
	activePass.detailsExpandedByTestId = nextDetailsExpanded;
	state.treeExpandedByPath = { ...nextTreeExpanded };
	state.detailsExpandedByTestId = { ...nextDetailsExpanded };

	suppressTogglePersist = true;
	setTimeout(() => {
		suppressTogglePersist = false;
	}, 0);

	saveState().catch((error) => {
		console.error(error);
	});

	if (!failedTests.length) {
		setActiveFeedback("Aucun test en echec a deplier.");
		return;
	}

	setActiveFeedback(`${failedTests.length} test(s) en echec deplié(s).`);
}

function renderActivePass() {
	const activePass = getActivePass();

	if (!activePass) {
		elements.emptyActive.classList.remove("hidden");
		elements.activePassContainer.classList.add("hidden");
		elements.copyFailedTestsBtn.disabled = true;
		elements.expandAllBtn.disabled = true;
		elements.collapseAllBtn.disabled = true;
		elements.expandFailedBtn.disabled = true;
		elements.activePassSummary.innerHTML = "";
		elements.activePassDate.textContent = "";
		elements.activePassBranchInput.value = "";
		elements.activePassBranchInput.disabled = true;
		elements.activePassEnvironmentSelect.value = "";
		elements.activePassEnvironmentSelect.disabled = true;
		setActiveFeedback("");
		elements.testsTree.innerHTML = "";
		return;
	}

	elements.emptyActive.classList.add("hidden");
	elements.activePassContainer.classList.remove("hidden");
	elements.copyFailedTestsBtn.disabled = false;
	elements.expandAllBtn.disabled = false;
	elements.collapseAllBtn.disabled = false;
	elements.expandFailedBtn.disabled = false;
	elements.activePassBranchInput.disabled = false;
	elements.activePassEnvironmentSelect.disabled = false;
	elements.activePassBranchInput.value = normalizeBranchName(activePass.branch);
	elements.activePassEnvironmentSelect.value = normalizeEnvironment(activePass.environment);
	renderActivePassSummary(activePass.tests);
	elements.activePassDate.textContent = `Creee le ${displayDate(activePass.createdAt)}`;
	renderActivePassTree(activePass);
}

function buildStaticStatusBadge(status) {
	const span = document.createElement("span");
	span.className = "status-static-icon";

	if (!status) {
		span.textContent = "⌛";
		span.title = "Non testé";
		span.setAttribute("aria-label", "Non testé");
		return span;
	}

	span.classList.add(`status-${status}`);
	span.textContent = STATUS_ICONS[status] || "⌛";
	span.title = STATUS_TITLES[status] || "Non testé";
	span.setAttribute("aria-label", STATUS_TITLES[status] || "Non testé");
	return span;
}

function getTestImages(test) {
	if (Array.isArray(test.resultImages) && test.resultImages.length) {
		return [...test.resultImages];
	}

	if (test.resultImageDataUrl) {
		return [test.resultImageDataUrl];
	}

	return [];
}

function createHistoryImageModal() {
	const modal = document.createElement("div");
	modal.className = "image-preview-modal hidden";

	const image = document.createElement("img");
	image.className = "image-preview-modal-image";

	const closeButton = document.createElement("button");
	closeButton.type = "button";
	closeButton.className = "image-preview-modal-close";
	closeButton.textContent = "✕";
	closeButton.title = "Fermer l'aperçu";
	closeButton.setAttribute("aria-label", "Fermer l'aperçu");

	function closeModal() {
		modal.classList.add("hidden");
		image.removeAttribute("src");
	}

	closeButton.addEventListener("click", closeModal);
	modal.addEventListener("click", (event) => {
		if (event.target === modal) {
			closeModal();
		}
	});

	modal.appendChild(image);
	modal.appendChild(closeButton);

	return {
		modal,
		open(imageSrc) {
			image.src = imageSrc;
			modal.classList.remove("hidden");
		}
	};
}

function createHistoryTestSheet(test, pass, openImagePreview) {
	const sheet = document.createElement("div");
	sheet.className = "history-test-sheet";

	const testName = test.testName || safeBasename(test.filePath);

	const jumpToActiveBtn = document.createElement("button");
	jumpToActiveBtn.type = "button";
	jumpToActiveBtn.className = "btn-secondary history-jump-btn";
	jumpToActiveBtn.textContent = pass.id === state.activePassId ? "Aller au test" : "Charger + aller au test";
	jumpToActiveBtn.title = "Charger la passe si nécessaire puis ouvrir ce test dans la passe active";
	jumpToActiveBtn.setAttribute(
		"aria-label",
		"Charger la passe si nécessaire puis ouvrir ce test dans la passe active"
	);
	jumpToActiveBtn.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();

		loadPassAndScrollToTest(pass.id, test.id).catch((error) => {
			console.error(error);
			setActiveFeedback("Impossible de charger la passe et d'ouvrir ce test.");
		});
	});

	const topRow = document.createElement("div");
	topRow.className = "history-test-sheet-top";

	const topName = document.createElement("div");
	topName.className = "history-test-sheet-name";

	const topNameLabel = document.createElement("span");
	topNameLabel.className = "history-test-sheet-label";
	topNameLabel.textContent = "Nom:";

	const topNameValue = document.createElement("span");
	topNameValue.className = "history-test-sheet-value";
	topNameValue.textContent = testName;

	topName.appendChild(topNameLabel);
	topName.appendChild(topNameValue);
	topRow.appendChild(topName);
	topRow.appendChild(jumpToActiveBtn);
	sheet.appendChild(topRow);

	const rows = [
		{ label: "Fichier", value: safeBasename(test.filePath) },
		{ label: "Path", value: test.filePath || "-" },
		{
			label: "Statut",
			value: test.status ? `${STATUS_ICONS[test.status] || ""} ${STATUS_TITLES[test.status] || ""}`.trim() : "⌛ Non testé"
		},
		{ label: "Mise à jour", value: displayDate(test.statusUpdatedAt, "-") },
		{ label: "Passe créée", value: displayDate(pass.createdAt, "-") },
		{ label: "Commentaire", value: (test.resultComment || "").trim() || "-" }
	];

	rows.forEach((entry) => {
		const row = document.createElement("div");
		row.className = "history-test-sheet-meta-row";

		const label = document.createElement("span");
		label.className = "history-test-sheet-label";
		label.textContent = `${entry.label}:`;

		const value = document.createElement("span");
		value.className = "history-test-sheet-value";
		value.textContent = entry.value;

		row.appendChild(label);
		row.appendChild(value);
		sheet.appendChild(row);
	});

	const images = getTestImages(test);
	const imagesBlock = document.createElement("div");
	imagesBlock.className = "history-test-sheet-images";

	const imagesLabel = document.createElement("div");
	imagesLabel.className = "history-test-sheet-label";
	imagesLabel.textContent = "Images:";
	imagesBlock.appendChild(imagesLabel);

	if (!images.length) {
		const emptyText = document.createElement("div");
		emptyText.className = "history-test-sheet-empty";
		emptyText.textContent = "Aucune image.";
		imagesBlock.appendChild(emptyText);
		sheet.appendChild(imagesBlock);
		return sheet;
	}

	const imagesWrap = document.createElement("div");
	imagesWrap.className = "test-details-image-wrap";

	images.forEach((imageDataUrl) => {
		const imageItem = document.createElement("div");
		imageItem.className = "test-details-image-item";

		const image = document.createElement("img");
		image.className = "test-details-image";
		image.src = imageDataUrl;
		image.title = "Agrandir";
		image.setAttribute("aria-label", "Agrandir l'image");
		image.addEventListener("click", () => {
			openImagePreview(imageDataUrl);
		});

		imageItem.appendChild(image);
		imagesWrap.appendChild(imageItem);
	});

	imagesBlock.appendChild(imagesWrap);
	sheet.appendChild(imagesBlock);

	return sheet;
}

function renderHistory() {
	elements.historyList.innerHTML = "";

	if (!state.passes.length) {
		elements.historyList.innerHTML = '<div class="empty-state">Aucune passe enregistree.</div>';
		return;
	}

	state.passes.forEach((pass) => {
		const node = elements.historyItemTemplate.content.cloneNode(true);
		const details = node.querySelector("details");
		const summary = node.querySelector("summary");
		const tbody = node.querySelector("tbody");
		const tableWrap = node.querySelector(".history-table-wrap");
		const isActivePass = pass.id === state.activePassId;
		const counts = collectTestsStatusCounts(pass.tests);
		const testedCount = Math.max(0, pass.tests.length - counts.nonTeste - counts.ignore);
		const imageModal = createHistoryImageModal();

		const summaryTitle = document.createElement("span");
		summaryTitle.className = "history-summary-title";

		const summaryMainLine = document.createElement("span");
		summaryMainLine.className = "history-summary-title-main";
		summaryMainLine.textContent = `${getDisplayBranchName(pass)} [${getDisplayEnvironmentName(pass)}]`;

		const summarySubLine = document.createElement("span");
		summarySubLine.className = "history-summary-title-sub";
		summarySubLine.textContent = `${displayDate(pass.createdAt)} - ${pass.tests.length} tests - ${counts.ignore} ignoré(s)`;

		summaryTitle.appendChild(summaryMainLine);
		summaryTitle.appendChild(summarySubLine);

		const loadPassBtn = document.createElement("button");
		loadPassBtn.type = "button";
		loadPassBtn.className = "btn-secondary history-load-btn";
		loadPassBtn.textContent = isActivePass ? "Chargée" : "Charger";
		loadPassBtn.disabled = isActivePass;
		if (isActivePass) {
			loadPassBtn.classList.add("is-loaded");
		}
		loadPassBtn.title = isActivePass ? "Passe déjà active" : "Charger cette passe";
		loadPassBtn.setAttribute("aria-label", loadPassBtn.title);
		loadPassBtn.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();

			setActivePass(pass.id).catch((error) => {
				console.error(error);
				setActiveFeedback("Impossible de charger cette passe.");
			});
		});

		const exportJsonBtn = document.createElement("button");
		exportJsonBtn.type = "button";
		exportJsonBtn.className = "btn-secondary history-load-btn";
		exportJsonBtn.textContent = "Exporter";
		exportJsonBtn.title = "Sauvegarder cette passe en JSON";
		exportJsonBtn.setAttribute("aria-label", "Sauvegarder cette passe en JSON");
		exportJsonBtn.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();

			try {
				downloadPassAsJson(pass);
				setActiveFeedback("Export JSON téléchargé.");
			} catch (error) {
				console.error(error);
				setActiveFeedback("Impossible de sauvegarder la passe en JSON.");
			}
		});

		const summaryActions = document.createElement("span");
		summaryActions.className = "history-summary-actions";
		summaryActions.appendChild(exportJsonBtn);
		summaryActions.appendChild(loadPassBtn);

		summary.innerHTML = "";
		summary.appendChild(summaryTitle);
		summary.appendChild(summaryActions);

		pass.tests.forEach((test) => {
			const row = document.createElement("tr");
			row.className = "history-test-row";
			row.tabIndex = 0;
			row.title = "Ouvrir la fiche du test";
			row.setAttribute("aria-label", `Ouvrir la fiche du test ${safeBasename(test.filePath)}`);

			const testCell = document.createElement("td");
			testCell.className = "history-test-name-cell";

			const testNameWrap = document.createElement("span");
			testNameWrap.className = "history-test-name-wrap";

			const testNameText = document.createElement("span");
			testNameText.className = "history-test-name-text";
			testNameText.textContent = safeBasename(test.filePath);
			testNameWrap.appendChild(testNameText);

			const testComment = normalizeResultComment(test.resultComment);
			if (testComment) {
				const testCommentText = document.createElement("span");
				testCommentText.className = "history-test-name-comment";
				testCommentText.textContent = `(${testComment})`;
				testCommentText.title = testComment;
				testNameWrap.appendChild(testCommentText);
			}

			testCell.appendChild(testNameWrap);

			const statusCell = document.createElement("td");
			statusCell.appendChild(buildStaticStatusBadge(test.status));

			const dateCell = document.createElement("td");
			dateCell.textContent = displayDate(test.statusUpdatedAt, "");

			row.appendChild(testCell);
			row.appendChild(statusCell);
			row.appendChild(dateCell);

			tbody.appendChild(row);

			const sheetRow = document.createElement("tr");
			sheetRow.className = "history-test-sheet-row hidden";

			const sheetCell = document.createElement("td");
			sheetCell.colSpan = 3;
			sheetCell.className = "history-test-sheet-cell";
			sheetCell.appendChild(createHistoryTestSheet(test, pass, imageModal.open));

			sheetRow.appendChild(sheetCell);
			tbody.appendChild(sheetRow);

			const toggleSheet = () => {
				sheetRow.classList.toggle("hidden");
				row.classList.toggle("is-expanded", !sheetRow.classList.contains("hidden"));
			};

			row.addEventListener("click", () => {
				toggleSheet();
			});

			row.addEventListener("keydown", (event) => {
				if (event.key !== "Enter" && event.key !== " ") {
					return;
				}

				event.preventDefault();
				toggleSheet();
			});
		});

		const passFooter = document.createElement("div");
		passFooter.className = "history-pass-footer";

		const deletePassBtn = document.createElement("button");
		deletePassBtn.type = "button";
		deletePassBtn.className = "history-delete-btn";
		deletePassBtn.textContent = "Supprimer la passe";
		deletePassBtn.disabled = isActivePass;
		if (isActivePass) {
			deletePassBtn.classList.add("is-disabled");
			deletePassBtn.title = "Impossible de supprimer la passe chargée";
			deletePassBtn.setAttribute("aria-label", "Impossible de supprimer la passe chargée");
		} else {
			deletePassBtn.title = "Supprimer cette passe";
			deletePassBtn.setAttribute("aria-label", "Supprimer cette passe");
		}
		deletePassBtn.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();

			if (isActivePass) {
				return;
			}

			const confirmed = confirm("Confirmer la suppression de cette passe ?");
			if (!confirmed) {
				return;
			}

			deletePass(pass.id)
				.then(() => {
					setActiveFeedback("Passe supprimée.");
				})
				.catch((error) => {
					console.error(error);
					setActiveFeedback("Impossible de supprimer cette passe.");
				});
		});

		passFooter.appendChild(deletePassBtn);
		tableWrap.appendChild(passFooter);

		tableWrap.appendChild(imageModal.modal);

		elements.historyList.appendChild(node);
	});
}

function setActivePassStickyVisible(isVisible) {
	elements.activePassStickyBanner.classList.toggle("hidden", !isVisible);
	elements.activePassStickyBanner.setAttribute("aria-hidden", String(!isVisible));
}

function updateActivePassStickyBanner() {
	const activePass = getActivePass();
	if (!activePass) {
		elements.activePassStickyMain.textContent = "";
		elements.activePassStickyBranch.textContent = "";
		elements.activePassStickyEnvironment.textContent = "";
		elements.activePassStickySummary.innerHTML = "";
		setActivePassStickyVisible(false);
		return;
	}

	elements.activePassStickyBranch.textContent = getDisplayBranchName(activePass);
	elements.activePassStickyEnvironment.textContent = `[${getDisplayEnvironmentName(activePass)}]`;
	renderActivePassSummaryInto(elements.activePassStickySummary, activePass.tests);

	const titleRowRect = elements.activePassTitleRow.getBoundingClientRect();
	const shouldShow = titleRowRect.bottom <= 0;
	setActivePassStickyVisible(shouldShow);
}

function getScrollContainer() {
	return document.scrollingElement || document.documentElement || document.body;
}

function normalizeScrollTop(value) {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return 0;
	}

	return Math.max(0, Math.round(value));
}

function restoreScrollPosition() {
	const container = getScrollContainer();
	const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
	const targetScrollTop = Math.min(normalizeScrollTop(state.scrollTop), maxScroll);

	isRestoringScroll = true;
	container.scrollTop = targetScrollTop;

	requestAnimationFrame(() => {
		isRestoringScroll = false;
		updateActivePassStickyBanner();
	});
}

function persistScrollPosition() {
	if (isRestoringScroll) {
		return;
	}

	const activePass = getActivePass();
	if (!activePass) {
		return;
	}

	const container = getScrollContainer();
	const currentScrollTop = normalizeScrollTop(container.scrollTop);
	activePass.scrollTop = currentScrollTop;
	state.scrollTop = currentScrollTop;

	if (scrollSaveTimer) {
		clearTimeout(scrollSaveTimer);
	}

	scrollSaveTimer = setTimeout(() => {
		saveState().catch((error) => {
			console.error(error);
		});
	}, 250);
}

function render() {
	renderActivePass();
	renderHistory();
	restoreScrollPosition();
	updateActivePassStickyBanner();
}

async function initialize() {
	await loadState();
	render();

	window.addEventListener("scroll", persistScrollPosition, { passive: true });
	window.addEventListener("scroll", updateActivePassStickyBanner, { passive: true });
	window.addEventListener("resize", updateActivePassStickyBanner);

	elements.showNewPassBtn.addEventListener("click", () => {
		toggleNewPassPanel(true);
	});
	elements.cancelNewPassBtn.addEventListener("click", cancelNewPassCreation);
	elements.createPassBtn.addEventListener("click", createPass);
	elements.modeManualBtn.addEventListener("click", () => {
		setNewPassMode("manual");
	});
	elements.modeScriptBtn.addEventListener("click", () => {
		setNewPassMode("script");
	});
	elements.generateScriptBtn.addEventListener("click", downloadHeadlessRunScript);
	elements.copyTestsFindCommandBtn.addEventListener("click", () => {
		copyTestsFindCommand().catch((error) => {
			console.error(error);
			elements.testsFindCommandFeedback.textContent = "Impossible de copier la commande.";
		});
	});
	elements.copyFailedTestsBtn.addEventListener("click", () => {
		copyFailedTestsList().catch((error) => {
			console.error(error);
			setActiveFeedback("Impossible de copier la liste des tests en echec.");
		});
	});
	elements.expandAllBtn.addEventListener("click", () => {
		setAllExpanded(true);
	});
	elements.collapseAllBtn.addEventListener("click", () => {
		setAllExpanded(false);
	});
	elements.expandFailedBtn.addEventListener("click", () => {
		expandFailedOnly();
	});
	elements.activePassBranchInput.addEventListener("change", () => {
		updateActivePassBranch(elements.activePassBranchInput.value).catch((error) => {
			console.error(error);
			setActiveFeedback("Impossible d'enregistrer la branche.");
		});
	});
	elements.activePassEnvironmentSelect.addEventListener("change", () => {
		updateActivePassEnvironment(elements.activePassEnvironmentSelect.value).catch((error) => {
			console.error(error);
			setActiveFeedback("Impossible d'enregistrer l'environnement.");
		});
	});
	elements.importPassBtn.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		elements.importPassInput.click();
	});
	elements.exportAllPassesBtn.addEventListener("click", (event) => {
		event.preventDefault();
		event.stopPropagation();
		downloadAllPassesAsZip();
	});
	elements.importPassInput.addEventListener("change", () => {
		const [file] = elements.importPassInput.files || [];
		importPassFromJsonFile(file)
			.catch((error) => {
				console.error(error);
				if (error.message === "invalid_json") {
					setActiveFeedback("JSON invalide. Vérifie le fichier importé.");
					return;
				}
				if (error.message === "invalid_import_format" || error.message === "invalid_import_tests") {
					setActiveFeedback("Format d'import invalide. JSON de passe attendu.");
					return;
				}
				setActiveFeedback("Impossible d'importer cette passe.");
			})
			.finally(() => {
				elements.importPassInput.value = "";
			});
	});
}

initialize();
