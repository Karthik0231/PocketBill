import { scoped } from '../database/branch';
import { db } from '../database/db';

// Called inside restore transactions. A clean browser has no PIN preferences.
export async function guardRestoredOwner() {
  const owners = await db.staffUsers.where('role').equals('owner').toArray();
  let protectedOwner = false;
  for (const user of owners) {
    if (user.isActive && user.pinSalt && user.pinHash && user.pinSalt !== 'default_salt_owner') {
      protectedOwner = true;
      await db.staffUsers.update(user.id, { restoredOwner: true });
    }
  }
  if (!protectedOwner && typeof localStorage !== 'undefined') {
    const policy = localStorage.getItem(scoped('pocketbill_security_settings'));
    if (policy && JSON.parse(policy).pinLockEnabled) throw new Error('Restore requires a configured owner PIN');
  }
}
