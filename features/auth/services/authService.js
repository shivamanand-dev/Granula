// Replace this boundary only when an authentication contract is available.
// It intentionally does not receive credentials or make a network request.
export async function authenticate() {
  return {
    error: "Authentication is not connected yet. Please try again later.",
  };
}
