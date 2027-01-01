/** Inspect object member names after JSON.parse has established valid syntax.
 * Only decode keys (including escaped equivalents), not string values.
 * @param {string} raw
 */
export function hasDuplicateJsonFields(raw) {
	/** @type {(Set<string>|null)[]} */
	const stack = [];
	let stringStart = 0;
	let stringEnd = 0;
	for (let i = 0; i < raw.length; i++) {
		switch (raw[i]) {
			case '"':
				stringStart = i;
				for (i++; raw[i] !== '"'; i++) {
					if (raw[i] === "\\") i++;
				}
				stringEnd = i + 1;
				break;
			case "{":
				stack.push(new Set());
				break;
			case "[":
				stack.push(null);
				break;
			case "}":
			case "]":
				stack.pop();
				break;
			case ":": {
				const keys = stack.at(-1);
				// Valid JSON guarantees this string is an object key.
				const key = JSON.parse(raw.slice(stringStart, stringEnd));
				if (keys?.has(key)) return true;
				keys?.add(key);
				break;
			}
		}
	}
	return false;
}
