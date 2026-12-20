/** "demo03" is shown as "Demo 03"; any other name is shown as it is. */
export function demoNumber(slot: string): string | null {
  const match = /^demo(\d+)$/.exec(slot);
  return match ? match[1] : null;
}

/** What the password box shows after a demo account is picked. The real password is never sent to the browser. */
export const DEMO_PASSWORD_MASK = '••••••••••••';
