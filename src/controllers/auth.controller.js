import * as authService from '../services/auth.service.js';

export async function register(req, res) {
  const result = await authService.register(req.valid.body, { ip: req.ip });
  res.status(201).location(`/api/v1/tenants/me`).json(result);
}

export async function login(req, res) {
  res.json(await authService.login(req.valid.body, { ip: req.ip }));
}

export async function refresh(req, res) {
  res.json(await authService.refresh(req.valid.body.refreshToken, { ip: req.ip }));
}

export async function logout(req, res) {
  await authService.logout(req.auth, req.valid.body.refreshToken, { allDevices: req.query.all === 'true' });
  res.status(204).end();
}

export function socketToken(req, res) {
  res.json(authService.socketToken(req.auth));
}

export async function me(req, res) {
  res.json(await authService.me(req.auth));
}
