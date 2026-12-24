/**
 * Builds a Zod v4 error map option replacing Zod v3's `required_error` and `invalid_type_error`.
 *
 * @param {string} requiredMessage - Message when the input is undefined.
 * @param {string} [invalidMessage] - Optional message when the input has an invalid type/value.
 * @returns {{ error: (issue: { input: unknown }) => string | undefined }}
 */
export const reqMsg = (requiredMessage, invalidMessage) => ({
  error: (issue) => (issue.input === undefined ? requiredMessage : invalidMessage),
});
