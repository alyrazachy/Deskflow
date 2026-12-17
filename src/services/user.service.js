import { User, RefreshToken } from '../models/index.js';
import { hashPassword } from './auth.service.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { paginate, pageMeta } from '../utils/pagination.js';

// Every query below is automatically limited to the caller's tenant by the tenantScope plugin.

export async function listUsers({ page, limit, role }) {
  const p = paginate({ page, limit });
  const filter = role ? { role } : {};
  const [data, total] = await Promise.all([
    User.find(filter).sort({ role: 1, name: 1 }).skip(p.skip).limit(p.limit),
    User.countDocuments(filter),
  ]);
  return { data, meta: pageMeta(p, total) };
}

export async function getUser(id) {
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  return user;
}

export async function createUser({ name, email, password, role }) {
  const exists = await User.exists({ email });
  if (exists) throw conflict('A user with this email already exists in your tenant', { field: 'email' }, 'USER_EXISTS');
  return User.create({ name, email, role, passwordHash: await hashPassword(password) });
}

export async function updateUser(auth, id, changes) {
  if (id === auth.userId && (changes.role || changes.isActive === false)) {
    throw badRequest('You cannot change your own role or deactivate yourself');
  }
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  if (changes.name) user.name = changes.name;
  if (changes.role) user.role = changes.role;
  if (typeof changes.isActive === 'boolean') user.isActive = changes.isActive;
  if (changes.password) user.passwordHash = await hashPassword(changes.password);
  await user.save();
  if (changes.isActive === false || changes.password) {
    await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
  return user;
}

export async function changeRole(auth, id, role) {
  if (id === auth.userId) throw badRequest('You cannot change your own role');
  const user = await User.findByIdAndUpdate(id, { $set: { role } }, { new: true, runValidators: true });
  if (!user) throw notFound('User');
  // the role is inside the user's JWTs: force a fresh login on every device
  await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  return user;
}

export async function deleteUser(auth, id) {
  if (id === auth.userId) throw badRequest('You cannot delete yourself');
  const user = await User.findOneAndDelete({ _id: id });
  if (!user) throw notFound('User');
  await RefreshToken.deleteMany({ userId: user._id });
}
