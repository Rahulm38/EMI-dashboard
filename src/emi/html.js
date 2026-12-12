// The one HTML escaper. Every template interpolation of data goes through esc (text or quoted attribute value).

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);

// Builds ` name="value"` (with the leading space), or '' when the value is null/undefined/false.
export const attr = (name, value) => (value == null || value === false ? '' : ` ${name}="${esc(value === true ? '' : value)}"`);
