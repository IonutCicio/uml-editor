/**
 * Recording state of the command history (see history.ts), kept in a leaf module so that
 * element models (e.g. JointJSPackage) can read it without importing history.ts, which
 * depends on the graph in utils.ts and would create an import cycle.
 */
export const recordingState = { depth: 0 };

/** True while a history command is open. */
export function isRecording(): boolean {
	return recordingState.depth > 0;
}
