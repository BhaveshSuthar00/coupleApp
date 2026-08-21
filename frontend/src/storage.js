const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';
const DEVICE = 'deviceId';

export function getAccessToken() {
  return localStorage.getItem(ACCESS);
}
export function getRefreshToken() {
  return localStorage.getItem(REFRESH);
}
export function getDeviceId() {
  return localStorage.getItem(DEVICE);
}
export function setTokens({ accessToken, refreshToken, deviceId }) {
  if (accessToken) localStorage.setItem(ACCESS, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH, refreshToken);
  if (deviceId != null) localStorage.setItem(DEVICE, String(deviceId));
}
export function clearTokens() {
  localStorage.removeItem(ACCESS);
  localStorage.removeItem(REFRESH);
  localStorage.removeItem(DEVICE);
}
