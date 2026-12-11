// Memory step (`/starter memory`): picks omp's `memory.backend` and holds what the generated AGENTS.md says about each
// backend. omp owns the backend settings (`/settings` → Memory, `/memory`); this plugin only adds the agent rules.
import * as path from "node:path";
import type { Exec, WizardUi } from "../setup";
import { applySettings, readSetting } from "./routing";
import { HOME, type MemoryBackend, type MemoryState, type SetupState } from "./state";

/** The AGENTS.md omp loads in every session: the memory rules live here. */
export const EVERY_SESSION_FILE = path.join(HOME, ".omp", "agent", "AGENTS.md");

/** Every `memory.backend` value with its label, in the order the step offers them. `omp config get` does not list them. */
export const MEMORY_BACKENDS: Record<MemoryBackend, string> = {
	off: "No memory subsystem",
	local: "Local session summaries (memory_summary.md)",
	hindsight: "Hindsight remote memory service",
	mnemopi: "Local SQLite recall/retain",
	sharpshooter: "Project decision files, consolidated in background",
};

const isBackend = (value: unknown): value is MemoryBackend => typeof value === "string" && value in MEMORY_BACKENDS;

/** omp's current `memory.backend`, or undefined when omp cannot be read or reports an unknown value. */
export async function readBackend(exec: Exec): Promise<MemoryBackend | undefined> {
	try {
		const value = await readSetting(exec, "memory.backend");
		return isBackend(value) ? value : undefined;
	} catch {
		return undefined;
	}
}

const DATA_RULE = "Never retain database query results, tool output that holds patient data, or secrets.";
const FACTS = "(decision, gotcha, convention, user preference, resolved failure)";
const RECALL_FIRST = "Before working a repo, `recall` its system map, conventions and invariants.";

/** The memory rules for AGENTS.md, or undefined when the backend gives the agent nothing to follow. */
export function memorySection(backend: MemoryBackend | undefined): string | undefined {
	let body: string;
	switch (backend) {
		case "hindsight":
			body = `Memory lives in omp's Hindsight backend; relevant memories are recalled when a session starts. ${RECALL_FIRST} When you learn a durable fact ${FACTS}, save it with \`retain\` (or \`learn\`). Search past memories with \`recall\`; use \`reflect\` to synthesize an answer from many. Update a stale memory instead of adding a contradicting one.`;
			break;
		case "mnemopi":
			body = `Memory lives in omp's local mnemopi store. ${RECALL_FIRST} When you learn a durable fact ${FACTS}, save it with \`retain\` (or \`learn\`). Search past memories with \`recall\`; use \`reflect\` to synthesize an answer from many. Edit or forget a memory with \`memory_edit\`. Update a stale memory instead of adding a contradicting one.`;
			break;
		case "local":
			body = `omp summarises sessions into memory automatically. When you learn a durable fact ${FACTS}, save it with \`learn\` if that tool is available.`;
			break;
		case "sharpshooter":
			body = "Decisions are kept as project decision files that omp consolidates in the background. Follow them unless the user overrides one.";
			break;
		default:
			return undefined;
	}
	return `# Memory\n\n${body}\n\n${DATA_RULE}\n`;
}

/**
 * Memory step: select omp's memory backend (the setting is changed only when the choice differs). Cancelling the backend choice returns the current state unchanged.
 */
export async function setupMemory(ui: WizardUi, exec: Exec, current: SetupState): Promise<MemoryState> {
	const unchanged: MemoryState = current.memory ?? { status: "skipped" };
	const live = await readBackend(exec);
	const mark = (backend: MemoryBackend) => `${backend}: ${MEMORY_BACKENDS[backend]}${backend === live ? " (current)" : ""}`;
	const options = (Object.keys(MEMORY_BACKENDS) as MemoryBackend[]).map(mark);
	const picked = await ui.select(`Memory backend (current: ${live ?? "unknown"})`, options);
	const backend = (Object.keys(MEMORY_BACKENDS) as MemoryBackend[]).find(b => mark(b) === picked);
	if (!backend) return unchanged;
	if (backend !== live) {
		try {
			await applySettings(exec, [{ key: "memory.backend", value: backend }]);
		} catch (error) {
			ui.notify(`Could not set memory.backend: ${error instanceof Error ? error.message : String(error)}`, "error");
			return unchanged;
		}
	}
	ui.notify(
		backend === "hindsight"
			? "memory.backend is hindsight. Next: set the server URL and token in /settings → Memory, or export HINDSIGHT_API_URL and HINDSIGHT_API_TOKEN. Takes effect in new sessions."
			: `memory.backend is ${backend}. Takes effect in new sessions. Tune it in /settings → Memory; /memory inspects it.`,
		"info",
	);
	return { status: "done", backend };
}
