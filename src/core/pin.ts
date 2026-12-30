// PINs are stored only as salted SHA-256 hashes (salt = employee id).
// Plaintext pinCode exists only transiently in form input; repository
// save/load scrubs it into pinHash. Server-side hashing lands in Batch 2.
export async function hashPin(pin: string, employeeId: string): Promise<string> {
  const data = new TextEncoder().encode(`dawamin-pin:${employeeId}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyPin(
  pin: string,
  employee: { id: string; pinCode?: string; pinHash?: string }
): Promise<boolean> {
  if (employee.pinHash) return (await hashPin(pin, employee.id)) === employee.pinHash;
  // Legacy plaintext (pre-Batch-1 in-memory seed): migrate on next save.
  return Boolean(employee.pinCode) && pin === employee.pinCode;
}
