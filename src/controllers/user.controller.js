import * as userService from '../services/user.service.js';

export async function list(req, res) {
  res.json(await userService.listUsers(req.valid.query));
}
export async function create(req, res) {
  const user = await userService.createUser(req.valid.body);
  res.status(201).location(`/api/v1/users/${user.id}`).json(user);
}
export async function get(req, res) {
  res.json(await userService.getUser(req.valid.params.id));
}
export async function update(req, res) {
  res.json(await userService.updateUser(req.auth, req.valid.params.id, req.valid.body));
}
export async function changeRole(req, res) {
  res.json(await userService.changeRole(req.auth, req.valid.params.id, req.valid.body.role));
}
export async function remove(req, res) {
  await userService.deleteUser(req.auth, req.valid.params.id);
  res.status(204).end();
}
